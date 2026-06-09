const http = require('http');
const https = require('https');
const crypto = require('crypto');
const modelProviderStore = require('./modelProviderStore');

const DEFAULT_TIMEOUT = 90000;

function errorMessage(err) {
  return err && err.message ? err.message : String(err || 'unknown error');
}

function stringValue(value, max = 2000) {
  return String(value || '').trim().slice(0, max);
}

function slugValue(value, fallback = '') {
  const raw = stringValue(value || fallback, 80).toLowerCase();
  return raw
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function arrayValue(value, maxItems = 20) {
  if (Array.isArray(value)) {
    return value.map((item) => stringValue(item, 120)).filter(Boolean).slice(0, maxItems);
  }
  return String(value || '')
    .split(/[\n,，、]/)
    .map((item) => stringValue(item, 120))
    .filter(Boolean)
      .slice(0, maxItems);
}

function normalizeCategoryOptions(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => ({
      categoryId: slugValue(item && item.categoryId, ''),
      name: stringValue((item && item.name) || '', 80),
    }))
    .filter((item) => item.categoryId)
    .slice(0, 40);
}

function categoryOptionsText(options) {
  if (!options.length) return '无可选分类，使用 doodle。';
  return options
    .map((item) => `- ${item.categoryId}${item.name ? `：${item.name}` : ''}`)
    .join('\n');
}

function pickCategoryId(value, fallback, options) {
  const raw = slugValue(value, '');
  const ids = new Set(options.map((item) => item.categoryId));
  if (raw && (!ids.size || ids.has(raw))) return raw;
  const fallbackId = slugValue(fallback, '');
  if (fallbackId && (!ids.size || ids.has(fallbackId))) return fallbackId;
  return options[0] ? options[0].categoryId : 'doodle';
}

function pickClient(url) {
  return String(url || '').startsWith('https:') ? https : http;
}

function sendJson(url, apiKey, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  return new Promise((resolve, reject) => {
    const request = pickClient(url).request(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Content-Length': String(body.length),
        Connection: 'close',
      },
      timeout: DEFAULT_TIMEOUT,
    }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      response.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch (_) {}
        if (response.statusCode < 200 || response.statusCode >= 300) {
          const message = data && data.error && data.error.message
            ? data.error.message
            : `HTTP ${response.statusCode}`;
          reject(Object.assign(new Error(message), { code: 1005, statusCode: response.statusCode }));
          return;
        }
        resolve(data);
      });
    });
    request.on('timeout', () => request.destroy(new Error(`Request timed out: ${url}`)));
    request.on('error', reject);
    request.write(body);
    request.end();
  });
}

function dataUrlFromAsset(asset = {}) {
  const raw = stringValue(asset.base64, 2 * 1024 * 1024);
  if (!raw) return '';
  if (raw.startsWith('data:')) return raw;
  const mimeType = stringValue(asset.mimeType || 'image/jpeg', 80);
  const base64 = raw.includes(',') ? raw.split(',').pop() : raw;
  return `data:${mimeType};base64,${base64}`;
}

function extractContent(payload) {
  const choice = payload && payload.choices && payload.choices[0];
  if (choice && choice.message && typeof choice.message.content === 'string') return choice.message.content;
  if (payload && typeof payload.output_text === 'string') return payload.output_text;
  return '';
}

function parseJsonObject(text) {
  const raw = stringValue(text, 12000);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (_) {}
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try { return JSON.parse(fenced[1]); } catch (_) {}
  }
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(raw.slice(start, end + 1)); } catch (_) {}
  }
  return null;
}

function aiPrompt(userPrompt, categoryId, existingStyleId, categoryOptions = []) {
  return [
    '你是 SnapDoodle 的灵感卡策划和图像风格 Prompt 编写助手。',
    '根据用户上传的预览图和文字说明，生成一张可发布的灵感卡草稿。',
    '必须从“可选分类”里判断这张灵感卡最适合归属哪个 categoryId，并原样返回该 categoryId。',
    '只返回 JSON，不要 Markdown，不要解释。',
    '',
    'JSON 字段：',
    '{',
    '  "categoryId": "必须从可选分类中选择一个 categoryId",',
    '  "styleId": "英文 slug，短且稳定",',
    '  "nameZh": "中文名，6-12 字",',
    '  "nameEn": "英文名",',
    '  "description": "小程序详情页说明，40-80 字",',
    '  "promptSummary": "用户能看懂的生成方向摘要，30-60 字",',
    '  "tags": ["3-6 个短标签"],',
    '  "suitableFor": ["3-6 个适合场景"],',
    '  "allowText": false,',
    '  "preserveIdentity": true,',
    '  "theme": {"start":"#FFFFFF","end":"#F8FAFC","accent":"#1677FF","ink":"#111827"},',
    '  "systemPrompt": "英文系统提示，要求专业、具体、避免商标水印",',
    '  "userPrompt": "英文生图风格规则，必须包含构图、材质、光线、色彩、主体保真、禁止低质结果",',
    '  "negativeHints": ["watermark","logo","random text"]',
    '}',
    '',
    `当前分类提示：${categoryId || '未指定，请自动判断'}`,
    `可选分类：\n${categoryOptionsText(categoryOptions)}`,
    `现有 styleId：${existingStyleId || '空'}`,
    `用户提示词：${userPrompt || '空'}`,
  ].join('\n');
}

function fallbackDraft(userPrompt, categoryId, existingStyleId) {
  const seed = stringValue(userPrompt || existingStyleId || 'ai-style', 60);
  const hash = crypto.createHash('sha1').update(seed).digest('hex').slice(0, 6);
  const styleId = slugValue(existingStyleId || seed, `ai-style-${hash}`) || `ai-style-${hash}`;
  return {
    styleId,
    nameZh: seed ? seed.slice(0, 12) : 'AI 灵感风格',
    nameEn: styleId.split('-').map((part) => part ? part[0].toUpperCase() + part.slice(1) : '').join(' '),
    description: userPrompt || '根据上传预览图和文字说明整理出的灵感卡草稿，可继续微调后发布。',
    promptSummary: userPrompt || '基于预览图与提示词自动整理生成方向。',
    tags: ['AI 草稿', '预览图', '可编辑'],
    suitableFor: ['头像', '日常照片', '社交分享'],
    allowText: false,
    preserveIdentity: true,
    theme: { start: '#F8FAFC', end: '#FFFFFF', accent: '#1677FF', ink: '#111827' },
    systemPrompt: 'You are an expert image style director. Create a polished image transformation preset from the provided reference and user brief.',
    userPrompt: [
      'Use the uploaded reference and user brief as the creative direction.',
      'Preserve the main subject identity and important scene logic.',
      'Apply a coherent visual style with intentional composition, lighting, color palette, texture, and finishing.',
      'Avoid watermarks, logos, random text, distorted faces, malformed hands, low quality, and messy layout.',
    ].join('\n'),
    negativeHints: ['watermark', 'logo', 'random text', 'distorted face', 'malformed hands', 'low quality'],
    categoryId,
  };
}

function cleanAiText(value, fallback, max) {
  const text = stringValue(value, max);
  if (!text) return stringValue(fallback, max);
  const compact = text.replace(/\s/g, '');
  if (/^[?？]+$/.test(compact)) return stringValue(fallback, max);
  return text;
}

function normalizeDraft(raw, context) {
  const fallback = fallbackDraft(context.userPrompt, context.categoryId, context.existingStyleId);
  const source = raw && typeof raw === 'object' ? raw : {};
  const theme = source.theme && typeof source.theme === 'object' ? source.theme : fallback.theme;
  const categoryId = pickCategoryId(source.categoryId, context.categoryId, context.categoryOptions || []);
  return {
    styleId: slugValue(source.styleId || context.existingStyleId || fallback.styleId, fallback.styleId),
    categoryId,
    name: {
      zh: cleanAiText(source.nameZh, fallback.nameZh, 80),
      en: cleanAiText(source.nameEn, fallback.nameEn, 120),
    },
    priority: 0,
    tags: arrayValue(source.tags || fallback.tags, 30),
    suitableFor: arrayValue(source.suitableFor || fallback.suitableFor, 30),
    description: cleanAiText(source.description, fallback.description, 500),
    promptSummary: cleanAiText(source.promptSummary, fallback.promptSummary, 500),
    previewTheme: {
      start: stringValue(theme.start || fallback.theme.start, 20),
      end: stringValue(theme.end || fallback.theme.end, 20),
      accent: stringValue(theme.accent || fallback.theme.accent, 20),
      ink: stringValue(theme.ink || fallback.theme.ink, 20),
    },
    allowText: source.allowText === true,
    preserveIdentity: source.preserveIdentity !== false,
    modelPrefer: stringValue(context.imageModel || 'cx/gpt-5.5-image', 100),
    params: { size: 'auto', quality: 'auto' },
    promptTemplate: {
      system: stringValue(source.systemPrompt || fallback.systemPrompt, 4000),
      user: stringValue(source.userPrompt || fallback.userPrompt, 8000),
      negativeHints: arrayValue(source.negativeHints || fallback.negativeHints, 50),
    },
    version: '1.0.0',
    status: 'active',
  };
}

async function callDraftModel(provider, params) {
  const model = provider.analysisModel || modelProviderStore.chooseAnalysisModel(provider.allModels || []);
  const url = `${provider.baseUrl}/chat/completions`;
  const text = aiPrompt(params.userPrompt, params.categoryId, params.existingStyleId, params.categoryOptions || []);
  const imageUrl = dataUrlFromAsset(params.asset);
  const withImagePayload = {
    model,
    messages: [{
      role: 'user',
      content: imageUrl
        ? [
          { type: 'text', text },
          { type: 'image_url', image_url: { url: imageUrl } },
        ]
        : text,
    }],
    temperature: 0.2,
  };
  try {
    const payload = await sendJson(url, provider.apiKey, withImagePayload);
    return { model, raw: extractContent(payload), usedImage: !!imageUrl, warning: '' };
  } catch (err) {
    const textOnlyPayload = {
      model,
      messages: [{ role: 'user', content: `${text}\n\n注意：当前模型不支持读取图片时，请仅根据用户提示词生成草稿。` }],
      temperature: 0.2,
    };
    const payload = await sendJson(url, provider.apiKey, textOnlyPayload);
    return {
      model,
      raw: extractContent(payload),
      usedImage: false,
      warning: `模型未接受图片输入，已使用提示词生成草稿：${errorMessage(err)}`,
    };
  }
}

async function generateStyleDraft(params = {}) {
  const draft = params.draft || params;
  const userPrompt = stringValue(draft.prompt, 2000);
  const categoryOptions = normalizeCategoryOptions(draft.categoryOptions);
  const categoryHint = slugValue(draft.categoryId, '');
  const fallbackCategoryId = pickCategoryId('', categoryHint, categoryOptions);
  const existingStyleId = slugValue(draft.styleId, '');
  const asset = draft.asset || {};
  if (!userPrompt && !asset.base64) {
    throw Object.assign(new Error('请先上传预览图或填写提示词'), { code: 1001 });
  }

  const provider = await modelProviderStore.resolveActiveImageProvider();
  let ai = { model: provider.analysisModel || '', raw: '', usedImage: false, warning: '' };
  let parsed = null;
  try {
    ai = await callDraftModel(provider, {
      userPrompt,
      categoryId: categoryHint,
      existingStyleId,
      categoryOptions,
      asset,
    });
    parsed = parseJsonObject(ai.raw);
  } catch (err) {
    ai.warning = `AI 草稿生成失败，已用本地规则生成可编辑草稿：${errorMessage(err)}`;
  }

  const style = normalizeDraft(parsed, {
    userPrompt,
    categoryId: fallbackCategoryId,
    categoryOptions,
    existingStyleId,
    imageModel: provider.defaultImageModel,
  });
  style.coverImage = '';
  style.sampleImages = [];

  return {
    style,
    asset: null,
    ai: {
      providerId: provider.providerId || '',
      model: ai.model || provider.analysisModel || '',
      usedImage: !!ai.usedImage,
      warning: ai.warning || '',
    },
  };
}

module.exports = {
  generateStyleDraft,
};
