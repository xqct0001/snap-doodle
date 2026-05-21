const path = require('path');
const http = require('http');
const https = require('https');

// All credentials and endpoints come exclusively from environment variables.
// Set OPENAI_API_KEY, OPENAI_BASE_URL, and optionally OPENAI_IMAGE_MODEL in the cloud
// function config.  For styles that prefer qwen-image-2-0-pro, also set QWEN_BASE_URL
// and QWEN_API_KEY (they fall back to the OpenAI values if the proxy handles both models).
// IMPORTANT: OPENAI_BASE_URL must use HTTPS in production.
const DEFAULT_API_KEY = process.env.OPENAI_API_KEY || '';
const DEFAULT_IMAGE_MODEL = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2';
const QWEN_API_KEY = process.env.QWEN_API_KEY || DEFAULT_API_KEY;

// Normalize at startup so all request paths in this module are always correct.
const DEFAULT_BASE_URL = normalizeBaseUrl(process.env.OPENAI_BASE_URL || '');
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
  const stripped = String(url || '').replace(/\/+$/, '');
  if (!stripped) return '';
  // Remove any number of leading slashes followed by v1 at the end,
  // then re-add exactly one /v1.  Handles /, /v1, //v1, ///v1, etc.
  const base = stripped.replace(/\/+v1$/, '');
  return `${base}/v1`;
}

function guessMimeType(filename) {
  const ext = path.extname(filename || '').toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function normalizeSize(size) {
  const raw = String(size || '1024x1024').toLowerCase();
  const match = raw.match(/^(\d+)x(\d+)$/);
  if (!match) return '1024x1024';
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (Math.abs(width - height) <= 64) return '1024x1024';
  return height > width ? '1024x1280' : '1280x1024';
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

function buildPrompt(style, hasInputImage) {
  const systemPrompt = style.promptTemplate && style.promptTemplate.system ? style.promptTemplate.system : '';
  const stylePrompt = style.promptTemplate && style.promptTemplate.user ? style.promptTemplate.user : '';
  const styleNegativeHints = style.promptTemplate && Array.isArray(style.promptTemplate.negativeHints)
    ? style.promptTemplate.negativeHints
    : [];
  const baseNegativeHints = [
    'watermark',
    'signature',
    'logo',
    'changed identity',
    'distorted face',
    'distorted eyes',
    'malformed hands',
    'extra fingers',
    'plastic skin',
    'over-smoothed skin',
    'low quality',
  ];
  const negativeHints = Array.from(new Set([...baseNegativeHints, ...styleNegativeHints]));
  const textRule = style.allowText
    ? 'Text is allowed only when explicitly required by the target style. Keep text minimal, generic, relevant, and visually integrated. Do not use real logos, trademarks, watermarks, or publication names.'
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

  return [
    systemPrompt,
    '',
    hasInputImage ? 'Edit the uploaded image according to the target style.' : 'Create an image according to the target style.',
    '',
    identityRule,
    'Allowed changes:',
    '- Outfit, background, lighting, color grading, composition, camera style, and artistic rendering.',
    '',
    'Text rule:',
    textRule,
    '',
    'Target style:',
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

// Calls POST /images/edits (multipart/form-data) — used when an input image is present.
async function callImageEdit(style, inputImage, baseUrl, apiKey, modelName) {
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
  const size = normalizeSize((style.params && style.params.size) ? style.params.size : '1024x1024');

  const multipart = buildMultipartBody({
    model: modelName,
    prompt: buildPrompt(style, true),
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

// Calls POST /images/generations (application/json) — used when there is no input image.
async function callImageGenerate(style, baseUrl, apiKey, modelName) {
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

  const quality = (style.params && style.params.quality) ? style.params.quality : 'medium';
  const size = normalizeSize((style.params && style.params.size) ? style.params.size : '1024x1024');

  const requestBody = Buffer.from(JSON.stringify({
    model: modelName,
    prompt: buildPrompt(style, false),
    size,
    quality,
    response_format: 'b64_json',
    output_format: 'png',
  }), 'utf8');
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

// Routes the request to the appropriate model and endpoint.
// When inputImage is provided, uses /images/edits.
// When inputImage is absent, falls back to /images/generations.
async function call(style, inputImage) {
  const modelPrefer = style.modelPrefer || DEFAULT_IMAGE_MODEL;

  const useQwen = modelPrefer === 'qwen-image-2-0-pro';
  const baseUrl = useQwen ? QWEN_BASE_URL : DEFAULT_BASE_URL;
  const apiKey = useQwen ? QWEN_API_KEY : DEFAULT_API_KEY;
  const modelName = useQwen ? 'qwen-image-2-0-pro' : DEFAULT_IMAGE_MODEL;

  if (inputImage) {
    return callImageEdit(style, inputImage, baseUrl, apiKey, modelName);
  }
  return callImageGenerate(style, baseUrl, apiKey, modelName);
}

module.exports = { call };
