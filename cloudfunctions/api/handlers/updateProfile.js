const { requireAuth } = require('../middleware/auth');
const { updateProfile, publicUserDoc } = require('./userStore');

module.exports = async (params) => {
  const authContext = requireAuth(params.authContext);
  const user = await updateProfile(authContext, params.profile || {});

  return {
    user: publicUserDoc(user),
  };
};
