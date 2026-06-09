const path = require('path');
const http = require('http');
const https = require('https');
const modelProviderStore = require('./handlers/modelProviderStore');
const generationProfileStore = require('./handlers/generationProfileStore');
const generationAdapters = require('./generationAdapters');

// Set OPENAI_API_KEY, OPENAI_BASE_URL, and optionally OPENAI_IMAGE_MODEL in the cloud
// function config. For 9Router Codex image models, point OPENAI_BASE_URL at the
// 9Router host and use one of the cx/*-image model ids.
const DEFAULT_API_KEY = process.env.OPENAI_API_KEY || '';
const DEFAULT_IMAGE_MODEL = process.env.CODEX_IMAGE_MODEL || process.env.OPENAI_GENERATION_IMAGE_MODEL || process.env.OPENAI_IMAGE_MODEL || 'cx/gpt-5.5-image';
const QWEN_API_KEY = process.env.QWEN_API_KEY || DEFAULT_API_KEY;
const GENERATION_API_KEY = process.env.CODEX_IMAGE_API_KEY || DEFAULT_API_KEY;
const EDIT_API_KEY = process.env.OPENAI_EDIT_API_KEY || DEFAULT_API_KEY;
const EDIT_IMAGE_MODEL = process.env.OPENAI_EDIT_IMAGE_MODEL || process.env.IMAGE_EDIT_MODEL || 'gpt-image-2';
const FALLBACK_IMAGE_MODELS = [
  'cx/gpt-5.5-image',
  'cx/gpt-5.4-image',
  'cx/gpt-5.3-image',
  'cx/gpt-5.2-image',
];

// Normalize at startup so all request paths in this module are always correct.
const DEFAULT_BASE_URL = normalizeBaseUrl(process.env.OPENAI_BASE_URL || '');
const GENERATION_BASE_URL = normalizeBaseUrl(
  process.env.CODEX_IMAGE_BASE_URL
    || process.env.OPENAI_GENERATION_BASE_URL
    || process.env.OPENAI_BASE_URL
    || ''
);
const EDIT_BASE_URL = normalizeBaseUrl(
  process.env.OPENAI_EDIT_BASE_URL
    || process.env.IMAGE_EDIT_BASE_URL
    || process.env.OPENAI_BASE_URL
    || ''
);
const QWEN_BASE_URL = normalizeBaseUrl(process.env.QWEN_BASE_URL || process.env.OPENAI_BASE_URL || '');

// Stay well under WeChat CloudBase's 300 s hard limit.
const DEFAULT_TIMEOUT = 280000;

// Ensures the URL ends with exactly one /v1 segment, regardless of what the operator typed.
// e.g. "http://host:8317"        → "http://host:8317/v1"
//      "http://host:8317/"       → "http://host:8317/v1"
//      "http://host:8317/v1"     → "http://host:8317/v1"
//      "http://host:8317/v1/"    → "http://host:8317/v1"
//      "http://host:8317///v1"   → "http://host:8317/v1"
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
  // Remove any number of leading slashes followed by v1 at the end,
  // then re-add exactly one /v1.  Handles /, /v1, //v1, ///v1, etc.
  const stripped = parsed.toString().replace(/\/+$/, '');
  const base = stripped.replace(/\/+v1$/, '');
  return `${base}/v1`;
}

function guessMimeType(filename) {
  const ext = path.extname(filename || '').toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function normalizeEditSize(size) {
  const raw = String(size || '1024x1024').toLowerCase();
  const match = raw.match(/^(\d+)x(\d+)$/);
  if (!match) return '1024x1024';
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (Math.abs(width - height) <= 64) return '1024x1024';
  return height > width ? '1024x1280' : '1280x1024';
}

function normalizeGenerationSize(size) {
  const raw = String(size || process.env.OPENAI_IMAGE_SIZE || 'auto').toLowerCase();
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

function normalizeModelId(modelId, fallback = DEFAULT_IMAGE_MODEL) {
  const raw = String(modelId || '').trim();
  if (!raw) return fallback;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,95}$/.test(raw)) return fallback;
  return raw;
}

function resolveBackgroundForModel() {
  return 'auto';
}

async function downloadBuffer(url) {
  const response = await sendRequest(url, { method: 'GET' });
  if (response.statusCode < 200 || response.statusCode >= 300) {
    throw new Error(`Failed to download generated image: ${response.statusCode}`);
  }
  return response.body;
}

function pickClient(url) {
  return String(url || '').startsWith('https:') ? https : http;
}

function sendRequest(url, options = {}, body = null, redirectCount = 0) {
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
        sendRequest(nextUrl, options, body, redirectCount + 1).then(resolve).catch(reject);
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

    if (body && body.length) {
      request.write(body);
    }
    request.end();
  });
}

function buildMultipartBody(fields, fileField) {
  const boundary = `----SnapDoodleBoundary${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
  const buffers = [];

  const pushText = (text) => {
    buffers.push(Buffer.from(text, 'utf8'));
  };

  Object.entries(fields).forEach(([key, value]) => {
    pushText(`--${boundary}\r\n`);
    pushText(`Content-Disposition: form-data; name="${key}"\r\n\r\n`);
    pushText(`${value}\r\n`);
  });

  pushText(`--${boundary}\r\n`);
  pushText(
    `Content-Disposition: form-data; name="${fileField.name}"; filename="${fileField.filename}"\r\n`
  );
  pushText(`Content-Type: ${fileField.contentType}\r\n\r\n`);
  buffers.push(fileField.buffer);
  pushText('\r\n');
  pushText(`--${boundary}--\r\n`);

  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    body: Buffer.concat(buffers),
  };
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
  const rawSystemPrompt = style.promptTemplate && style.promptTemplate.system ? style.promptTemplate.system : '';
  const systemPrompt = adaptStylePrompt(rawSystemPrompt, hasInputImage);
  const rawStylePrompt = style.promptTemplate && style.promptTemplate.user ? style.promptTemplate.user : '';
  const stylePrompt = adaptStylePrompt(rawStylePrompt, hasInputImage);
  const styleSummary = getStyleSummary(style);
  const aspectRatioRule = buildAspectRatioRule(options.aspectRatio, hasInputImage, isFreeTextOnly);
  const imageControlRule = buildImageControlRule(options.imageControl, hasInputImage);
  const styleNegativeHints = style.promptTemplate && Array.isArray(style.promptTemplate.negativeHints)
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
    : style.allowText
    ? [
      'Text is allowed only when explicitly required by the target style.',
      'Use short, clean, decorative text; keep it legible and integrated into the design.',
      'For Chinese text, use simple real Chinese phrases only; avoid fake characters, duplicated words, and dense paragraphs.',
      'Do not use real logos, trademarks, watermarks, publication names, or brand marks.',
    ].join(' ')
    : 'Do not add readable text, watermark, logo, signature, captions, labels, UI elements, or brand marks.';
  const identityRule = hasInputImage && style.preserveIdentity !== false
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

// Parses the image result from the API response, supporting three formats:
//   1. Standard Images API:     data[0].b64_json
//   2. Standard Images API URL: data[0].url  (fetched and returned as Buffer)
//   3. Responses API fallback:  output[].{type:"image_generation_call"}.result (base64)
async function parseImageResponse(payload) {
  if (!payload) throw new Error('Empty response from image API');

  // Format 1 & 2 — standard Images API
  const data = payload.data;
  if (Array.isArray(data) && data.length > 0) {
    const item = data[0];
    if (item.b64_json) {
      return Buffer.from(item.b64_json, 'base64');
    }
    if (item.url) {
      return downloadBuffer(item.url);
    }
  }

  // Format 3 — Responses API
  const output = payload.output;
  if (Array.isArray(output)) {
    for (const item of output) {
      if (item.type === 'image_generation_call' && item.result) {
        return Buffer.from(item.result, 'base64');
      }
    }
  }

  throw new Error(
    'Unrecognised image API response format — expected data[0].b64_json, ' +
    'data[0].url, or output[].image_generation_call'
  );
}

function parseImageModels(payload) {
  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(payload && payload.data)
      ? payload.data
      : Array.isArray(payload && payload.models)
        ? payload.models
        : [];
  return rawList
    .map((item) => {
      if (typeof item === 'string') return { id: item, label: item };
      const id = item && (item.id || item.model || item.name);
      if (!id) return null;
      return {
        ...item,
        id: String(id),
        label: String(item.label || item.displayName || item.name || id),
      };
    })
    .filter(Boolean);
}

async function listImageModels() {
  let provider = null;
  try {
    provider = await modelProviderStore.resolveActiveImageProvider();
  } catch (err) {
    console.warn('[modelRouter] resolve active provider failed:', err && err.message ? err.message : err);
  }
  const providerModels = provider && Array.isArray(provider.models)
    ? provider.models.filter(Boolean)
    : [];
  const defaultModel = normalizeModelId(
    provider && provider.defaultImageModel,
    DEFAULT_IMAGE_MODEL
  );
  const fallback = {
    defaultModel,
    models: (providerModels.length ? providerModels : FALLBACK_IMAGE_MODELS)
      .map((id) => ({ id, label: id, fallback: true })),
    source: provider && provider.source !== 'env' ? 'admin-config' : 'fallback',
    provider: modelProviderStore.runtimeProviderPublic(provider || {}),
  };

  const baseUrl = provider && provider.baseUrl ? provider.baseUrl : GENERATION_BASE_URL;
  const apiKey = provider && provider.apiKey ? provider.apiKey : GENERATION_API_KEY;
  if (!baseUrl || !apiKey) return fallback;

  let remote = null;
  try {
    remote = await modelProviderStore.fetchModels(baseUrl, apiKey);
  } catch (err) {
    console.warn('[modelRouter] fetch image models failed:', err && err.message ? err.message : err);
    return fallback;
  }

  const models = (remote.models || []).map((id) => ({ id, label: id }));
  if (!models.length) return fallback;
  return {
    defaultModel: models.some((item) => item.id === defaultModel)
      ? defaultModel
      : models[0].id,
    models,
    source: provider && provider.source !== 'env' ? 'admin-provider' : 'remote',
    provider: modelProviderStore.runtimeProviderPublic(provider || {}),
  };
}

// Calls POST /images/edits (multipart/form-data) — used when an input image is present.
async function callImageEdit(style, inputImage, baseUrl, apiKey, modelName, options = {}) {
  if (!apiKey) {
    throw new Error(
      `API key for model "${modelName}" is not configured. ` +
      'Set OPENAI_API_KEY (or QWEN_API_KEY for Qwen models) in the cloud function environment.'
    );
  }
  if (!baseUrl) {
    throw new Error(
      `Base URL for model "${modelName}" is not configured. ` +
      'Set OPENAI_BASE_URL (or QWEN_BASE_URL for Qwen models) in the cloud function environment.'
    );
  }

  const quality = (style.params && style.params.quality) ? style.params.quality : 'medium';
  const size = normalizeEditSize(options.size || sizeForAspectRatio(options.aspectRatio) || ((style.params && style.params.size) ? style.params.size : '1024x1024'));

  const multipart = buildMultipartBody({
    model: modelName,
    prompt: buildPrompt(style, true, options.prompt || '', options),
    size,
    quality,
    response_format: 'b64_json',
    output_format: 'png',
  }, {
    name: 'image',
    filename: inputImage.filename || 'source.jpg',
    contentType: inputImage.mimeType || guessMimeType(inputImage.filename),
    buffer: inputImage.buffer,
  });
  const response = await sendRequest(`${baseUrl}/images/edits`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': multipart.contentType,
      'Content-Length': String(multipart.body.length),
      Connection: 'close',
    },
  }, multipart.body);

  const text = response.body.toString('utf8');
  let payload = null;
  try { payload = text ? JSON.parse(text) : null; } catch (_) {}

  if (response.statusCode < 200 || response.statusCode >= 300) {
    const message =
      payload && payload.error && payload.error.message
        ? payload.error.message
        : `Image edit request failed: HTTP ${response.statusCode}`;
    throw new Error(message);
  }

  const imageBuffer = await parseImageResponse(payload);
  return { imageBuffer, model: modelName };
}

// Calls POST /images/generations (application/json). 9Router's Codex adapter
// also accepts a reference image in body.image/body.images for image-to-image.
async function callImageGenerate(style, baseUrl, apiKey, modelName, options = {}) {
  if (!apiKey) {
    throw new Error(
      `API key for model "${modelName}" is not configured. ` +
      'Set OPENAI_API_KEY in the cloud function environment.'
    );
  }
  if (!baseUrl) {
    throw new Error(
      `Base URL for model "${modelName}" is not configured. ` +
      'Set OPENAI_BASE_URL in the cloud function environment.'
    );
  }

  const quality = options.quality || process.env.OPENAI_IMAGE_QUALITY || 'auto';
  const size = normalizeGenerationSize(options.size || sizeForAspectRatio(options.aspectRatio) || (style.params && style.params.size));
  const background = resolveBackgroundForModel(options.background || process.env.OPENAI_IMAGE_BACKGROUND || 'auto', modelName);

  const hasInputImage = !!(options.inputImage && options.inputImage.buffer);
  const requestPayload = {
    model: modelName,
    prompt: buildPrompt(style, hasInputImage, options.prompt || '', options),
    size,
    quality,
    background,
    image_detail: options.imageDetail || process.env.OPENAI_IMAGE_DETAIL || 'high',
    response_format: 'b64_json',
    output_format: options.outputFormat || 'png',
  };
  const image = imageToDataUrl(options.inputImage);
  if (image) requestPayload.image = image;

  const requestBody = Buffer.from(JSON.stringify(requestPayload), 'utf8');
  const response = await sendRequest(`${baseUrl}/images/generations`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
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

  const imageBuffer = await parseImageResponse(payload);
  return { imageBuffer, model: modelName };
}

// Routes the request to the selected model and endpoint. 9Router exposes
// image-to-image through /images/generations with body.image, not /images/edits.
async function call(style, inputImage, options = {}) {
  let provider = null;
  let generationProfile = null;
  try {
    provider = await modelProviderStore.resolveActiveImageProvider();
  } catch (err) {
    console.warn('[modelRouter] resolve active provider failed:', err && err.message ? err.message : err);
  }
  try {
    generationProfile = await generationProfileStore.resolveActiveGenerationProfile();
  } catch (err) {
    console.warn('[modelRouter] resolve active generation profile failed:', err && err.message ? err.message : err);
  }
  const defaultModel = normalizeModelId(provider && provider.defaultImageModel, DEFAULT_IMAGE_MODEL);
  const modelPrefer = normalizeModelId(options.modelId || defaultModel, defaultModel);
  const useQwen = !provider && modelPrefer === 'qwen-image-2-0-pro';
  const runtimeProvider = {
    ...(provider || {}),
    baseUrl: useQwen ? QWEN_BASE_URL : ((provider && provider.baseUrl) || GENERATION_BASE_URL),
    apiKey: useQwen ? QWEN_API_KEY : ((provider && provider.apiKey) || GENERATION_API_KEY),
  };
  const runtimeProfile = generationProfile || generationProfileStore.defaultGenerationProfile();
  const modelName = useQwen ? 'qwen-image-2-0-pro' : modelPrefer;
  const result = await generationAdapters.generateImage({
    style,
    provider: runtimeProvider,
    profile: runtimeProfile,
    inputImage,
    options: {
      ...options,
      modelId: modelName,
    },
  });
  return {
    ...result,
    providerId: provider && provider.providerId ? provider.providerId : '',
    profileId: runtimeProfile.profileId || '',
  };
}

module.exports = { call, listImageModels, resolveBackgroundForModel };
