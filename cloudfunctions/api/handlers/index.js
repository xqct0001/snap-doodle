const getStyles = require('./getStyles');
const admin = require('./admin');
const login = require('./login');
const getMe = require('./getMe');
const updateProfile = require('./updateProfile');
const prepareUpload = require('./prepareUpload');
const generate = require('./generate');
const getImageModels = require('./getImageModels');
const getCreationConfig = require('./getCreationConfig');
const getJob = require('./getJob');
const getHistory = require('./getHistory');
const deleteJob = require('./deleteJob');
const markLocalResultLost = require('./markLocalResultLost');

module.exports = {
  admin,
  getStyles,
  login,
  getMe,
  updateProfile,
  prepareUpload,
  generate,
  getImageModels,
  getCreationConfig,
  getJob,
  getHistory,
  deleteJob,
  markLocalResultLost,
};
