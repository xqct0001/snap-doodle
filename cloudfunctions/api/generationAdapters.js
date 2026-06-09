const path = require('path');
const http = require('http');
const https = require('https');

const DEFAULT_TIMEOUT = 280000;

function guessMimeType(filename) {
  const ext = path.extname(filename || '').toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function normalizeBaseUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  let parsed;
  try {
    parsed = new URL(raw);
  } catch (_) {
    return '';
  }
  if (parsed.username || parsed.password || parsed.hash) return '';
  const allowInsecure = process.env.SNAPDOODLE_ALLOW_INSECURE_MODEL_UPSTREAM === 'true'
    || process.env.ALLOW_INSECURE_MODEL_UPSTREAM === 'true';
  if (parsed.protocol !== 'https:' && !(allowInsecure && parsed.protocol === 'http:')) return '';
  const stripped = parsed.toString().replace(/\/+$/, '');
  const base = stripped.replace(/\/+v1$/, '');
  return `${base}/v1`;
}

function joinUrl(baseUrl, endpointPath) {
  const base = normalizeBaseUrl(baseUrl);
  if (!base) return '';
  const pathName = `/${String(endpointPath || '/images/generations').replace(/^\/+/, '')}`;
  return `${base}${pathName}`;
}

function normalizeGenerationSize(size) {
  const raw = String(size || 'auto').toLowerCase();
  if (raw === 'auto') return 'auto';
  const match = raw.match(/^(\d+)x(\d+)$/);
  if (match) {
    const width = Math.max(16, Math.floor(Number(match[1]) / 16) * 16);
    const height = Math.max(16, Math.floor(Number(match[2]) / 16) * 16);
    return `${width}x${height}`;
  }
  return 'auto';
}

function sizeForAspectRatio(aspectRatio) {
  const value = String(aspectRatio || 'auto').toLowerCase();
  if (value === '1:1') return '1024x1024';
  if (value === '3:4') return '960x1280';
  if (value === '4:5') return '1024x1280';
  if (value === '9:16') return '720x1280';
  if (value === '16:9') return '1280x720';
  if (value === '4:3') return '1280x960';
  if (value === '5:4') return '1280x1024';
  return '';
}

function imageToDataUrl(inputImage) {
  if (!inputImage || !inputImage.buffer) return '';
  const mimeType = inputImage.mimeType || guessMimeType(inputImage.filename);
  return `data:${mimeType};base64,${inputImage.buffer.toString('base64')}`;
}

function pickClient(url) {
  return String(url || '').startsWith('https:') ? https : http;
}

function defaultSendRequest(url, options = {}, body = null, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    const client = pickClient(url);
    const request = client.request(url, {
      method: options.method || 'GET',
      headers: options.headers || {},
      timeout: DEFAULT_TIMEOUT,
    }, (response) => {
      const statusCode = response.statusCode || 0;
      const headers = response.headers || {};

      if (statusCode >= 300 && statusCode < 400 && headers.location && redirectCount < 3) {
        response.resume();
        const nextUrl = new URL(headers.location, url).toString();
        defaultSendRequest(nextUrl, options, body, redirectCount + 1).then(resolve).catch(reject);
        return;
      }

      const chunks = [];
      response.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      response.on('end', () => {
        resolve({
          statusCode,
          headers,
          body: Buffer.concat(chunks),
        });
      });
    });

    request.on('timeout', () => {
      request.destroy(new Error(`Request timed out: ${url}`));
    });
    request.on('error', reject);

    if (body && body.length) request.write(body);
    request.end();
  });
}

async function defaultDownloadBuffer(url) {
  const response = await defaultSendRequest(url, { method: 'GET' });
  if (response.statusCode < 200 || response.statusCode >= 300) {
    throw new Error(`Failed to download generated image: ${response.statusCode}`);
  }
  return response.body;
}

function adaptStylePrompt(stylePrompt, hasInputImage) {
  if (hasInputImage) return stylePrompt;
  return String(stylePrompt || '')
    .replace(/Edit the uploaded photo according to the instructions\./gi, 'Create a new image according to the user request and target style.')
    .replace(/uploaded portrait photo/gi, 'requested portrait subject')
    .replace(/uploaded landscape photo/gi, 'requested landscape scene')
    .replace(/uploaded photo/gi, 'user requested scene')
    .replace(/uploaded image/gi, 'user requested scene')
    .replace(/this photo/gi, 'the requested scene')
    .replace(/this image/gi, 'the requested scene')
    .replace(/original photo/gi, 'requested scene')
    .replace(/original image/gi, 'requested scene')
    .replace(/Preserve the original/gi, 'Keep the requested')
    .replace(/preserving the original/gi, 'keeping the requested')
    .replace(/Keep the original/gi, 'Keep the requested');
}

function getStyleSummary(style) {
  if (!style) return '';
  if (style.prompt && style.prompt.summary) return style.prompt.summary;
  if (style.display && style.display.promptSummary) return style.display.promptSummary;
  return style.description || '';
}

function buildAspectRatioRule(aspectRatio, hasInputImage, isFreeTextOnly = false) {
  const value = String(aspectRatio || 'auto').toLowerCase();
  if (value === '1:1') return 'Output framing: use a square 1:1 composition.';
  if (value === '4:5') return 'Output framing: use a vertical 4:5 composition, suitable for social posts and magazine portraits.';
  if (value === '5:4') return 'Output framing: use a horizontal 5:4 composition, suitable for editorial landscape layouts.';
  if (isFreeTextOnly) return 'Output framing: choose a natural composition that best fits the user request.';
  return hasInputImage
    ? 'Output framing: keep the uploaded image framing when possible; adapt only when the selected style needs a cleaner composition.'
    : 'Output framing: choose a natural composition that best fits the user request and selected style.';
}

function buildImageControlRule(imageControl, hasInputImage) {
  if (!hasInputImage) return '';
  const value = String(imageControl || 'balanced').toLowerCase();
  if (value === 'strict') {
    return [
      'Reference control:',
      '- Strongly preserve the uploaded image subject, identity, object count, camera angle, and core crop.',
      '- Treat style as surface treatment: lighting, palette, material, background cleanup, and graphic design.',
      '- Avoid large pose, age, body, facial, or scene logic changes.',
    ].join('\n');
  }
  if (value === 'loose') {
    return [
      'Reference control:',
      '- Keep the main subject recognizable, but allow stronger art-direction changes.',
      '- Background, outfit, props, composition rhythm, and mood may change when they improve the selected style.',
      '- Do not invent a different identity or a conflicting subject.',
    ].join('\n');
  }
  return [
    'Reference control:',
    '- Preserve the uploaded image subject and important scene logic.',
    '- Allow background, lighting, palette, styling, and composition improvements that fit the selected style.',
    '- Keep identity and key objects recognizable.',
  ].join('\n');
}

function buildPrompt(style, hasInputImage, userPrompt = '', options = {}) {
  const isFreeTextOnly = !!(style && style.freeTextOnly && !hasInputImage);
  const rawSystemPrompt = style && style.promptTemplate && style.promptTemplate.system ? style.promptTemplate.system : '';
  const systemPrompt = adaptStylePrompt(rawSystemPrompt, hasInputImage);
  const rawStylePrompt = style && style.promptTemplate && style.promptTemplate.user ? style.promptTemplate.user : '';
  const stylePrompt = adaptStylePrompt(rawStylePrompt, hasInputImage);
  const styleSummary = getStyleSummary(style);
  const aspectRatioRule = buildAspectRatioRule(options.aspectRatio, hasInputImage, isFreeTextOnly);
  const imageControlRule = buildImageControlRule(options.imageControl, hasInputImage);
  const styleNegativeHints = style && style.promptTemplate && Array.isArray(style.promptTemplate.negativeHints)
    ? style.promptTemplate.negativeHints
    : [];
  const baseNegativeHints = [
    'watermark',
    'signature',
    'logo',
    'brand logo',
    'copyright mark',
    'changed identity',
    'different person',
    'unrecognizable subject',
    'distorted face',
    'distorted eyes',
    'malformed hands',
    'extra fingers',
    'duplicated limbs',
    'duplicated subject unless the style explicitly asks for multiple versions',
    'plastic skin',
    'over-smoothed skin',
    'AI artifacts',
    'messy layout',
    'random text',
    'gibberish text',
    'low quality',
  ];
  const negativeHints = Array.from(new Set([...baseNegativeHints, ...styleNegativeHints]));
  const textRule = isFreeTextOnly
    ? [
      'Readable text is allowed only when the user explicitly asks for it.',
      'Use short, clean, legible text and follow the user wording when provided.',
      'For Chinese text, use real Chinese characters only; avoid fake characters, duplicated words, and dense paragraphs.',
      'Do not use real logos, trademarks, watermarks, publication names, or brand marks.',
    ].join(' ')
    : style && style.allowText
      ? [
        'Text is allowed only when explicitly required by the target style.',
        'Use short, clean, decorative text; keep it legible and integrated into the design.',
        'For Chinese text, use simple real Chinese phrases only; avoid fake characters, duplicated words, and dense paragraphs.',
        'Do not use real logos, trademarks, watermarks, publication names, or brand marks.',
      ].join(' ')
      : 'Do not add readable text, watermark, logo, signature, captions, labels, UI elements, or brand marks.';
  const identityRule = hasInputImage && style && style.preserveIdentity !== false
    ? [
      'Identity preservation:',
      '- Preserve the person\'s identity, facial features, face shape, hairstyle, age impression, skin texture, and natural expression.',
      '- Do not turn the person into another person.',
      '- Do not distort the face, eyes, hands, or body.',
      '- Avoid plastic skin, excessive beautification, and unnatural facial changes.',
      '',
    ].join('\n')
    : '';
  const inputRule = hasInputImage
    ? [
      'Input image handling:',
      '- Treat the uploaded image as the source of truth.',
      '- Keep the main subject, core scene, viewpoint, and important spatial relationships recognizable.',
      '- Remove distractions only when the style explicitly benefits from a cleaner composition.',
      '- Do not invent extra people, pets, objects, or limbs unless the target style explicitly asks for them.',
      '',
    ].join('\n')
    : '';
  const priorityRule = isFreeTextOnly
    ? [
      'Prompt hierarchy:',
      '- The user request is the only content and style contract: subject, scene, action, objects, mood, rendering, and any explicitly requested text.',
      '- Do not apply hidden presets, example subjects, house styles, stickers, doodles, magazine layouts, or template effects.',
      '- If the user request is brief, fill missing details naturally without changing the requested subject or implied style.',
    ].join('\n')
    : hasInputImage
      ? [
        'Prompt hierarchy:',
        '- The uploaded image is the source of truth for the subject, identity, scene, viewpoint, and key spatial relationships.',
        '- The user request is an optional content adjustment. Apply it when it does not conflict with preserving the uploaded image.',
        '- The selected style preset controls visual treatment: medium, palette, lighting, layout mood, and decorative rules.',
      ].join('\n')
      : [
        'Prompt hierarchy:',
        '- The user request is the content contract: subject, scene, action, objects, mood, and any explicitly requested text.',
        '- The selected style preset controls visual treatment: medium, palette, lighting, layout mood, and decorative rules.',
        '- The selected style preset is not a hidden content prompt; do not import example subjects from the preset into the result.',
        '- Do not replace the user-requested subject or scene just because the style preset examples mention a different kind of photo.',
      ].join('\n');
  const generationFocus = isFreeTextOnly
    ? [
      'Generation focus:',
      '- Build the full image from the user request only.',
      '- Match any visual direction stated by the user, but do not add an extra preset style.',
      '- If the request does not specify a style, choose a coherent polished rendering that supports the subject.',
    ]
    : hasInputImage
      ? [
        'Allowed changes:',
        '- Outfit, background, lighting, color grading, composition, camera style, and artistic rendering.',
      ]
      : [
        'Generation focus:',
        '- Build the image content from the user request first.',
        '- Apply the selected style as the rendering direction, not as a replacement for the requested content.',
        '- If the user request is brief, fill missing details in a way that matches the selected style preset.',
      ];
  const compositionRule = [
    'Composition and quality:',
    '- Produce one polished final image, not a before/after comparison.',
    '- Keep the result clean, intentional, and ready for social sharing.',
    '- Preserve useful negative space and avoid overcrowding.',
    '- Use coherent lighting, believable materials, and crisp details.',
    isFreeTextOnly
      ? '- Keep the result aligned with the user request without adding a hidden preset style.'
      : hasInputImage
        ? '- Keep the requested style strong but do not destroy the original photo logic.'
        : '- Keep the requested style strong but do not override the requested subject, scene, or action.',
  ].join('\n');

  return [
    systemPrompt,
    '',
    isFreeTextOnly
      ? 'Create an image from the user request only.'
      : (hasInputImage ? 'Edit the uploaded image according to the target style.' : 'Create an image according to the target style.'),
    '',
    priorityRule,
    '',
    userPrompt ? 'User request:' : '',
    userPrompt ? String(userPrompt).trim() : '',
    userPrompt ? '' : '',
    inputRule,
    identityRule,
    imageControlRule,
    ...generationFocus,
    '',
    aspectRatioRule,
    '',
    compositionRule,
    '',
    'Text rule:',
    textRule,
    '',
    !isFreeTextOnly && styleSummary ? 'Selected style preset:' : '',
    !isFreeTextOnly && styleSummary ? styleSummary : '',
    !isFreeTextOnly && styleSummary ? '' : '',
    isFreeTextOnly ? 'Free text generation rule:' : 'Target style:',
    stylePrompt,
    '',
    'Avoid:',
    negativeHints.join(', '),
  ].filter(Boolean).join('\n');
}

async function parseImageResponse(payload, options = {}) {
  if (!payload) throw new Error('Empty response from image API');
  const parser = options.responseParser || 'autoImage';

  if (parser === 'autoImage' || parser === 'dataB64Json') {
    const data = payload.data;
    if (Array.isArray(data) && data.length > 0 && data[0].b64_json) {
      return Buffer.from(data[0].b64_json, 'base64');
    }
    if (parser === 'dataB64Json') {
      throw new Error('Unrecognised image API response format: expected data[0].b64_json');
    }
  }

  if (parser === 'autoImage' || parser === 'dataUrl') {
    const data = payload.data;
    if (Array.isArray(data) && data.length > 0 && data[0].url) {
      const downloadBuffer = options.downloadBuffer || defaultDownloadBuffer;
      return downloadBuffer(data[0].url);
    }
    if (parser === 'dataUrl') {
      throw new Error('Unrecognised image API response format: expected data[0].url');
    }
  }

  if (parser === 'autoImage' || parser === 'responsesImageCall') {
    const output = payload.output;
    if (Array.isArray(output)) {
      for (const item of output) {
        if (item.type === 'image_generation_call' && item.result) {
          return Buffer.from(item.result, 'base64');
        }
      }
    }
    if (parser === 'responsesImageCall') {
      throw new Error('Unrecognised image API response format: expected output[].image_generation_call');
    }
  }

  throw new Error(
    'Unrecognised image API response format - expected data[0].b64_json, ' +
    'data[0].url, or output[].image_generation_call'
  );
}

function resolveDefaultParams(profile = {}) {
  return profile.defaultParams || {};
}

function buildOpenAiImagesJsonPayload(style, profile, inputImage, options = {}) {
  const defaults = resolveDefaultParams(profile);
  const hasInputImage = !!(inputImage && inputImage.buffer);
  if (hasInputImage && profile.imageInputMode === 'unsupported') {
    throw new Error(`Generation profile "${profile.profileId || ''}" does not support image input`);
  }

  const size = normalizeGenerationSize(options.size || sizeForAspectRatio(options.aspectRatio) || defaults.size || (style.params && style.params.size));
  const requestPayload = {
    model: options.modelId,
    prompt: buildPrompt(style, hasInputImage, options.prompt || '', options),
    size,
    quality: options.quality || defaults.quality || 'auto',
    background: options.background || defaults.background || 'auto',
    image_detail: options.imageDetail || defaults.imageDetail || 'high',
    response_format: defaults.responseFormat || 'b64_json',
    output_format: options.outputFormat || defaults.outputFormat || 'png',
  };

  if (hasInputImage && profile.imageInputMode !== 'none') {
    requestPayload[profile.imageField || 'image'] = imageToDataUrl(inputImage);
  }
  return requestPayload;
}

async function generateImage(params = {}) {
  const {
    style,
    provider,
    profile,
    inputImage,
    options = {},
    sendRequest = defaultSendRequest,
    downloadBuffer = defaultDownloadBuffer,
  } = params;
  if (!provider || !provider.apiKey) {
    throw new Error(`API key for model "${options.modelId || ''}" is not configured.`);
  }
  if (!provider.baseUrl) {
    throw new Error(`Base URL for model "${options.modelId || ''}" is not configured.`);
  }
  const endpoint = joinUrl(provider.baseUrl, profile && profile.endpointPath);
  if (!endpoint) {
    throw new Error(`Base URL for model "${options.modelId || ''}" must be HTTPS.`);
  }
  if (!profile || profile.protocol !== 'openai-images-json') {
    throw new Error(`接口模板尚未接入运行适配器：${profile && profile.protocol ? profile.protocol : 'empty'}`);
  }

  const requestPayload = buildOpenAiImagesJsonPayload(style, profile, inputImage, options);
  const requestBody = Buffer.from(JSON.stringify(requestPayload), 'utf8');
  const response = await sendRequest(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${provider.apiKey}`,
      'Content-Type': 'application/json',
      'Content-Length': String(requestBody.length),
      Connection: 'close',
    },
  }, requestBody);

  const text = response.body.toString('utf8');
  let payload = null;
  try { payload = text ? JSON.parse(text) : null; } catch (_) {}

  if (response.statusCode < 200 || response.statusCode >= 300) {
    const message =
      payload && payload.error && payload.error.message
        ? payload.error.message
        : `Image generation request failed: HTTP ${response.statusCode}`;
    throw new Error(message);
  }

  const imageBuffer = await parseImageResponse(payload, {
    responseParser: profile.responseParser || 'autoImage',
    downloadBuffer,
  });
  return {
    imageBuffer,
    model: options.modelId,
    requestSummary: {
      endpointPath: profile.endpointPath,
      protocol: profile.protocol,
      profileId: profile.profileId || '',
    },
  };
}

module.exports = {
  buildOpenAiImagesJsonPayload,
  buildPrompt,
  generateImage,
  joinUrl,
  normalizeBaseUrl,
  parseImageResponse,
};
