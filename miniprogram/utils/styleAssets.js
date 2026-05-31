const { CLOUD_ENV } = require('./cloud');

const CLOUD_BUCKET = '636c-cloud1-d0ga0f2se408e0548-1433314568';
const STYLE_COVER_DIR = 'style-covers';
const STYLE_COVER_EXT = 'jpg';
const LOCAL_STYLE_COVER_DIR = '/assets/style-covers';

function buildStyleCoverFileId(styleId) {
  if (!styleId || !CLOUD_ENV || !CLOUD_BUCKET) return '';
  return `cloud://${CLOUD_ENV}.${CLOUD_BUCKET}/${STYLE_COVER_DIR}/${styleId}.${STYLE_COVER_EXT}`;
}

function buildLocalStyleCoverPath(styleId) {
  if (!styleId) return '';
  return `${LOCAL_STYLE_COVER_DIR}/${styleId}.${STYLE_COVER_EXT}`;
}

module.exports = {
  CLOUD_BUCKET,
  STYLE_COVER_DIR,
  STYLE_COVER_EXT,
  LOCAL_STYLE_COVER_DIR,
  buildStyleCoverFileId,
  buildLocalStyleCoverPath,
};
