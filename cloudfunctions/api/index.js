const handlers = require('./handlers');
const { auth, validate, logger } = require('./middleware');

exports.main = async (event, context) => {
  const startTime = Date.now();
  const { action } = event;

  try {
    const authContext = auth.getAuthContext(context);
    const { openId } = authContext;

    let handler;
    switch (action) {
      case 'login':
        handler = handlers.login;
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
      case 'getJob':
        handler = handlers.getJob;
        break;
      case 'getHistory':
        handler = handlers.getHistory;
        break;
      case 'deleteJob':
        handler = handlers.deleteJob;
        break;
      default:
        return { code: -1, message: `Unknown action: ${action}` };
    }

    const errors = validate.check(action, event);
    if (errors.length) {
      return { code: 1001, message: errors.join('; ') };
    }

    const result = await handler({ ...event, openId, authContext });
    logger.log(action, openId, Date.now() - startTime, true);
    return { code: 0, data: result };
  } catch (err) {
    logger.error(action, err);
    return {
      code: err.code || 9999,
      message: err.message || '系统异常',
    };
  }
};
