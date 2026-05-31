const { requireAuth } = require('../middleware/auth');
const { ensureUser, publicUserDoc } = require('./userStore');

module.exports = async (params) => {
  const authContext = requireAuth(params.authContext);
  const user = await ensureUser(authContext);

  return {
    user: publicUserDoc(user),
  };
};
