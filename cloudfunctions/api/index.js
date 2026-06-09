const handlers = require('./handlers');
const { auth, validate, logger } = require('./middleware');

const ADMIN_PAGE_URL = 'https://cloud1-d0ga0f2se408e0548-1433314568.tcloudbaseapp.com/snapdoodle-admin/index.html?v=20260609-admin-titlebar-v26';
const BASE_HTTP_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'content-type',
  vary: 'Origin',
};

function normalizeOrigin(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    return url.origin;
  } catch (_) {
    return '';
  }
}

function adminAllowedOrigins() {
  const configured = String(process.env.SNAPDOODLE_ADMIN_ALLOWED_ORIGINS || '')
    .split(/[\s,]+/)
    .map(normalizeOrigin)
    .filter(Boolean);
  return new Set([normalizeOrigin(ADMIN_PAGE_URL), ...configured].filter(Boolean));
}

function requestOrigin(rawEvent) {
  const headers = rawEvent && rawEvent.headers ? rawEvent.headers : {};
  return normalizeOrigin(headers.origin || headers.Origin || '');
}

function httpHeaders(rawEvent, extra = {}) {
  const headers = { ...BASE_HTTP_HEADERS, ...extra };
  const origin = requestOrigin(rawEvent);
  if (origin && adminAllowedOrigins().has(origin)) {
    headers['access-control-allow-origin'] = origin;
  }
  return headers;
}

function parseHttpEvent(event) {
  if (!event || !event.httpMethod) {
    return { isHttp: false, event: event || {} };
  }
  if (event.httpMethod === 'OPTIONS') {
    return { isHttp: true, isPreflight: true, event: {} };
  }

  let body = {};
  const rawBody = event.isBase64Encoded && event.body
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  if (typeof rawBody === 'string' && rawBody.trim()) {
    try {
      body = JSON.parse(rawBody);
    } catch (_) {
      body = {};
    }
  } else if (rawBody && typeof rawBody === 'object') {
    body = rawBody;
  }

  return {
    isHttp: true,
    event: {
      ...(event.queryStringParameters || {}),
      ...body,
    },
  };
}

function respond(payload, isHttp, statusCode = 200, rawEvent = null) {
  if (!isHttp) return payload;
  return {
    statusCode,
    headers: httpHeaders(rawEvent),
    body: JSON.stringify(payload),
  };
}

function redirectToAdminPage(rawEvent) {
  return {
    statusCode: 302,
    headers: {
      ...httpHeaders(rawEvent),
      'content-type': 'text/html; charset=utf-8',
      location: ADMIN_PAGE_URL,
    },
    body: `<!doctype html><meta charset="utf-8"><title>SnapDoodle Admin</title><a href="${ADMIN_PAGE_URL}">Open SnapDoodle Admin</a>`,
  };
}

exports.main = async (rawEvent, context) => {
  const startTime = Date.now();
  const parsed = parseHttpEvent(rawEvent);
  if (parsed.isPreflight) {
    return {
      statusCode: 204,
      headers: httpHeaders(rawEvent),
      body: '',
    };
  }

  const event = parsed.event;
  const isHttp = parsed.isHttp;
  const { action } = event;

  try {
    if (isHttp && rawEvent.httpMethod === 'GET' && !action) {
      return redirectToAdminPage(rawEvent);
    }

    if (isHttp && action !== 'admin') {
      return respond({ code: 1003, message: 'HTTP access is only enabled for admin actions' }, true, 403, rawEvent);
    }

    const authContext = auth.getAuthContext(context);
    const { openId } = authContext;

    let handler;
    switch (action) {
      case 'admin':
        handler = handlers.admin;
        break;
      case 'login':
        handler = handlers.login;
        break;
      case 'getMe':
        handler = handlers.getMe;
        break;
      case 'updateProfile':
        handler = handlers.updateProfile;
        break;
      case 'getStyles':
        handler = handlers.getStyles;
        break;
      case 'prepareUpload':
        handler = handlers.prepareUpload;
        break;
      case 'generate':
        handler = handlers.generate;
        break;
      case 'getImageModels':
        handler = handlers.getImageModels;
        break;
      case 'getCreationConfig':
        handler = handlers.getCreationConfig;
        break;
      case 'getJob':
        handler = handlers.getJob;
        break;
      case 'getHistory':
        handler = handlers.getHistory;
        break;
      case 'deleteJob':
        handler = handlers.deleteJob;
        break;
      case 'markLocalResultLost':
        handler = handlers.markLocalResultLost;
        break;
      default:
        return respond({ code: -1, message: `Unknown action: ${action}` }, isHttp, 200, rawEvent);
    }

    const errors = validate.check(action, event);
    if (errors.length) {
      return respond({ code: 1001, message: errors.join('; ') }, isHttp, 200, rawEvent);
    }

    const result = await handler({ ...event, openId, authContext });
    logger.log(action, openId, Date.now() - startTime, true);
    return respond({ code: 0, data: result }, isHttp, 200, rawEvent);
  } catch (err) {
    logger.error(action, err);
    return respond({
      code: err.code || 9999,
      message: err.message || '系统异常',
    }, isHttp, 200, rawEvent);
  }
};
