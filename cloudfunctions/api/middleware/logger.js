function log(action, openId, duration, success) {
  console.log(JSON.stringify({
    action, openId, duration, success, time: new Date().toISOString(),
  }));
}

function error(action, err) {
  console.error(JSON.stringify({
    action, error: err.message, stack: err.stack, time: new Date().toISOString(),
  }));
}

module.exports = { log, error };
