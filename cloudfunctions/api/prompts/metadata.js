const CATEGORY_THEMES = {
  doodle: { start: '#FFE0EC', end: '#FFF6FA', accent: '#FF6B9D', ink: '#7D3551' },
  film: { start: '#F7E6D0', end: '#FFF8EF', accent: '#D48848', ink: '#694A21' },
  toy: { start: '#E4F4FF', end: '#F6FBFF', accent: '#4FA0D8', ink: '#29516B' },
  portrait: { start: '#EEE7FF', end: '#FAF8FF', accent: '#8A73E6', ink: '#4F4580' },
  magazine: { start: '#FFE8E2', end: '#FFF8F6', accent: '#E17C5C', ink: '#7A4332' },
  infographic: { start: '#DDF5EE', end: '#F6FFFB', accent: '#3BAA80', ink: '#1E5C47' },
  creative: { start: '#FFECCF', end: '#FFF9EF', accent: '#D7922E', ink: '#6C4B14' },
};

const CLOUD_ENV = 'cloud1-d0ga0f2se408e0548';
const CLOUD_BUCKET = '636c-cloud1-d0ga0f2se408e0548-1433314568';
const STYLE_COVER_DIR = 'style-covers';
const STYLE_COVER_EXT = 'jpg';

const metadata = {
  'milan-chibi-scrapbook': {
    description: '米兰旅行手帐、Chibi 分身、粉白涂鸦拼贴',
    allowText: true,
    previewTheme: { start: '#FFE0EC', end: '#FFF6FA', accent: '#FF6B9D', ink: '#7D3551' },
  },
  'minimal-diptych-sticker': {
    description: '极简双联构图、主体贴纸、纯色背景',
    allowText: true,
    previewTheme: { start: '#DDF3FF', end: '#F8FCFF', accent: '#1DA4E8', ink: '#225B78' },
  },
  'aaa-game-landscape': {
    description: '3A 游戏 CG 景观、虚幻引擎质感、明亮 HDR',
    allowText: false,
    preserveIdentity: false,
    previewTheme: { start: '#DDF5EE', end: '#F6FFFB', accent: '#3BAA80', ink: '#1E5C47' },
  },
  'doodle-travel': {
    description: '手写涂鸦、贴纸描边、旅行日记感',
    allowText: false,
  },
  'doodle-poetic': {
    description: '诗意手写文字、治愈文案氛围',
    allowText: true,
  },
  'doodle-playful': {
    description: '互动线条、趣味涂鸦、搞怪注释',
    allowText: true,
  },
  'macaron-doodle': {
    description: '马卡龙配色、韩系手账插画感',
    allowText: true,
  },
  'film-90s': {
    description: '强闪光、胶片颗粒、90 年代时间感',
    allowText: true,
  },
  polaroid: {
    description: '拍立得边框、怀旧泛黄胶片感',
    allowText: true,
  },
  vhs: {
    description: '录像带扫描线、低保真复古影像',
    allowText: true,
  },
  scrapbook: {
    description: '撕纸拼贴、胶带花材、复古手账',
    allowText: true,
  },
  'chibi-toy': {
    description: 'Q 版潮玩手办、透明玩具包装',
    allowText: true,
  },
  'plush-3d': {
    description: '柔软毛绒材质、治愈 3D 质感',
    allowText: false,
  },
  crayon: {
    description: '蜡笔笔触、童趣绘本插画风',
    allowText: false,
  },
  ghibli: {
    description: '手绘动画感、暖光治愈氛围',
    allowText: false,
  },
  anime: {
    description: '日系动漫头像、清晰线稿上色',
    allowText: false,
  },
  'pixel-art': {
    description: '16 位像素游戏感、复古颗粒边缘',
    allowText: false,
  },
  'ms-paint': {
    description: '鼠标涂鸦、灵魂画手搞怪效果',
    allowText: false,
  },
  'magazine-vogue': {
    description: '高级时尚封面、杂志排版大片',
    allowText: true,
  },
  'magazine-korean': {
    description: '韩系清透、留白排版、杂志感',
    allowText: true,
  },
  lookbook: {
    description: '穿搭标注、色卡元素、品牌画册感',
    allowText: true,
  },
  'infographic-knowledge': {
    description: '小红书知识卡、清晰分点排版',
    allowText: true,
  },
  'infographic-tutorial': {
    description: '步骤教程卡、三段式说明布局',
    allowText: true,
  },
  'infographic-data': {
    description: '数据大字报、深色信息可视化',
    allowText: true,
  },
  'mini-me': {
    description: '手指小人、3D 卡通分身创意照',
    allowText: false,
  },
  'manga-panel': {
    description: '黑白漫画分镜、网点和速度线',
    allowText: true,
  },
  'sticker-pack': {
    description: '多表情贴纸包、粗白描边社交感',
    allowText: true,
  },
  'anti-ai': {
    description: '粗粝闪光、反精致胶片随手感',
    allowText: false,
  },
};

const defaultMetadata = {
  description: '',
  sampleImages: [],
  preserveIdentity: true,
  allowText: false,
  owner: 'snapdoodle',
  status: 'active',
  archivedAt: '',
  archivedReason: '',
  replacedBy: '',
};

function buildStyleCoverFileId(styleId) {
  if (!styleId || !CLOUD_ENV || !CLOUD_BUCKET) return '';
  return `cloud://${CLOUD_ENV}.${CLOUD_BUCKET}/${STYLE_COVER_DIR}/${styleId}.${STYLE_COVER_EXT}`;
}

function pickTheme(categoryId, previewTheme) {
  return {
    ...(CATEGORY_THEMES[categoryId] || CATEGORY_THEMES.doodle),
    ...(previewTheme || {}),
  };
}

function applyStyleMetadata(style) {
  const item = metadata[style.styleId] || {};
  const theme = pickTheme(style.categoryId, item.previewTheme || style.previewTheme);
  const coverImage = style.coverImage || item.coverImage || buildStyleCoverFileId(style.styleId);
  const sampleImages = (item.sampleImages && item.sampleImages.length)
    ? item.sampleImages
    : (style.sampleImages && style.sampleImages.length ? style.sampleImages : (coverImage ? [coverImage] : []));
  const status = item.status || style.status || (style.isActive === false ? 'archived' : 'active');
  const updatedAt = style.updatedAt || item.updatedAt || '';

  return {
    ...style,
    ...defaultMetadata,
    ...item,
    coverImage,
    sampleImages,
    status,
    isActive: status === 'active',
    description: item.description || style.description || '',
    allowText: style.allowText !== undefined ? style.allowText : !!item.allowText,
    preserveIdentity: item.preserveIdentity !== undefined
      ? item.preserveIdentity
      : (style.preserveIdentity !== undefined ? style.preserveIdentity : defaultMetadata.preserveIdentity),
    previewTheme: theme,
    owner: item.owner || style.owner || defaultMetadata.owner,
    updatedAt,
    createdAt: style.createdAt || item.createdAt || updatedAt,
    archivedAt: item.archivedAt || style.archivedAt || '',
    archivedReason: item.archivedReason || style.archivedReason || '',
    replacedBy: item.replacedBy || style.replacedBy || '',
    promptSummary: item.promptSummary || style.promptSummary || item.description || style.description || '',
  };
}

module.exports = {
  CATEGORY_THEMES,
  applyStyleMetadata,
};
