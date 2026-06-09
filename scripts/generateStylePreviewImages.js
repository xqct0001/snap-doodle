const fs = require('fs');
const path = require('path');
const prompts = require('../cloudfunctions/api/prompts');

const repoRoot = path.resolve(__dirname, '..');
const outputDir = path.join(repoRoot, 'output', 'style-covers');
const cloudbaseConfig = JSON.parse(fs.readFileSync(path.join(repoRoot, 'cloudbaserc.json'), 'utf8'));
const apiConfig = (cloudbaseConfig.functions || []).find((item) => item.name === 'api') || {};
const envVars = apiConfig.envVariables || {};

Object.entries(envVars).forEach(([key, value]) => {
  if (!process.env[key] && value) process.env[key] = String(value);
});

const modelRouter = require('../cloudfunctions/api/modelRouter');

fs.mkdirSync(outputDir, { recursive: true });

const STYLE_SCENES = {
  'doodle-travel': {
    zh: '旅行日记涂鸦',
    visual: '暖调旅行照片，咖啡杯、笔记本、街景和阳光，叠加白色手绘描边、星星、箭头、爱心和贴纸感元素，小红书旅行手账氛围。',
  },
  'doodle-poetic': {
    zh: '诗意手写文案风',
    visual: '柔和风景或日常瞬间，留白充足，白色手写注释、云朵线条和轻盈装饰，安静治愈。',
  },
  'doodle-playful': {
    zh: '互动涂鸦风',
    visual: '人物或宠物日常抓拍，手绘线条顺着动作延伸，动态箭头、搞怪批注、俏皮 doodle 强互动感。',
  },
  'macaron-doodle': {
    zh: '马卡龙治愈涂鸦',
    visual: '奶油底色，粉蓝黄马卡龙配色，韩系手账插画感，小人、云朵、几何 doodle 很轻松治愈。',
  },
  'film-90s': {
    zh: '90年代闪光灯',
    visual: '90 年代一次性胶片抓拍，强直闪、暖黄褪色、颗粒明显、边缘过曝、随手拍的真实感。',
  },
  polaroid: {
    zh: '拍立得风',
    visual: '旧拍立得白边相纸、轻微失焦和漏光，温暖泛黄，怀旧感强。',
  },
  vhs: {
    zh: 'VHS录像带风',
    visual: '低清 4:3 画幅、扫描线、色散重影、家用摄像机暂停画面感。',
  },
  scrapbook: {
    zh: '复古拼贴画',
    visual: '多张撕边照片、胶带、花材、旧日期章拼成暖棕色复古手账页。',
  },
  'chibi-toy': {
    zh: '3D Chibi潮玩',
    visual: 'Q 版大头 3D 手办人物，放在透明玩具包装盒里，像商店陈列新品。',
  },
  'plush-3d': {
    zh: '3D毛绒质感',
    visual: '整个场景和主体都变成软乎乎的毛绒玩偶材质，立体、治愈、可爱。',
  },
  crayon: {
    zh: '蜡笔画风',
    visual: '明亮蜡笔笔触、故意涂出线的上色、儿童绘本和童趣装饰。',
  },
  ghibli: {
    zh: '吉卜力动画风',
    visual: '手绘动画质感，暖金色夕光、柔软水彩背景、治愈系电影场景。',
  },
  anime: {
    zh: '日系动漫头像',
    visual: '清晰线稿、明亮赛璐璐上色、大眼高光，标准日漫头像感。',
  },
  'pixel-art': {
    zh: '像素画风',
    visual: '16-bit 游戏截图质感，明显像素格、有限配色、复古游戏角色。',
  },
  'ms-paint': {
    zh: '灵魂画手风',
    visual: '白底低手感鼠标涂鸦头像，线条歪扭、五官离谱、配色生硬，像 30 秒画出来的表情包热梗。',
  },
  'color-doodle-portrait': {
    zh: '彩绘涂鸦头像',
    visual: '彩色手绘头像，黑色草稿线、亮色马克笔色块、活泼涂鸦背景，人物可爱但保留手绘随性感。',
  },
  'magazine-vogue': {
    zh: '时尚杂志封面',
    visual: '高奢杂志大片，干净大图、封面大片构图、高级时尚感，不带真实文字。',
  },
  'magazine-korean': {
    zh: '韩系杂志风',
    visual: '清透粉调、细白边框、极简韩系生活方式杂志氛围，留白舒服。',
  },
  lookbook: {
    zh: '品牌Lookbook风',
    visual: '服装品牌画册页感，干净大图、造型展示、编辑感很强，不带真实品牌字样。',
  },
  'infographic-knowledge': {
    zh: '知识科普卡',
    visual: '小红书知识卡风格，分区明确、图文信息感强，但只用抽象信息块不出现可读文字。',
  },
  'infographic-tutorial': {
    zh: '教程步骤图',
    visual: '三段式步骤海报，分块清晰，教学封面感觉强，不出现可读文字。',
  },
  'infographic-data': {
    zh: '数据可视化卡',
    visual: '深色信息卡风格，大数字主视觉、几何图表元素、专业科技感，但无可读文字。',
  },
  'mini-me': {
    zh: 'Mini-Me手指小人',
    visual: '真人手里捏着一个自己的 3D 卡通分身，浅景深棚拍感，可爱像个人 IP 海报。',
  },
  'manga-panel': {
    zh: '漫画分镜风',
    visual: '黑白漫画多格分镜、网点、速度线、剧情感强的日漫故事页。',
  },
  'manga-aura-portrait': {
    zh: '漫画蓝光人像',
    visual: '真人半身人像站在巨大的黑白漫画角色脸前，背景是克制的漫画海报拼贴，紫色动漫眼睛作为视觉焦点，人物轮廓有电蓝色边缘光和少量发光粒子，整体高级冷感、干净不杂乱。',
  },
  'sticker-pack': {
    zh: '贴纸包风',
    visual: '同一人物做成多表情贴纸组合，粗白边、透明底贴纸感，像聊天表情包套装。',
  },
  'anti-ai': {
    zh: '反精致风',
    visual: '粗粝闪光、轻糊、偏斜构图、漏光红眼，像 1998 年随手翻出的废片。',
  },
};

function buildCoverStyle(style) {
  const meta = STYLE_SCENES[style.styleId] || {};
  const title = meta.zh || (style.name && (style.name.zh || style.name.en)) || style.styleId;
  const visual = meta.visual || style.promptSummary || style.description || '';

  return {
    ...style,
    modelPrefer: 'gpt-image-2',
    promptTemplate: {
      system: 'You are creating a high-quality preview cover image for a style library in a WeChat mini program.',
      user: [
        `Create one polished vertical style preview image for "${title}".`,
        `Visual direction: ${visual}`,
        'The result must instantly communicate the style at thumbnail size.',
        'No watermark, no logo, no interface chrome, no readable text, no collage template blocks.',
        'Use a clean central composition with strong visual identity and premium social-media-ready polish.',
      ].join(' '),
      negativeHints: ['watermark', 'signature', 'logo', 'readable text', 'UI screenshot', 'blank background'],
    },
    params: {
      ...(style.params || {}),
      size: '1024x1280',
      quality: 'high',
    },
    allowText: false,
    preserveIdentity: false,
  };
}

async function main() {
  const catalog = prompts.getDisplayCatalog();
  const styles = [];
  const requestedIds = process.argv.slice(2);
  for (const category of catalog.categories || []) {
    for (const item of category.styles || []) {
      const fullStyle = prompts.getStyle(item.styleId, { includeArchived: true });
      if (fullStyle && (!requestedIds.length || requestedIds.includes(fullStyle.styleId))) {
        styles.push(fullStyle);
      }
    }
  }

  for (const style of styles) {
    const outputFile = path.join(outputDir, `${style.styleId}.png`);
    if (fs.existsSync(outputFile)) {
      console.log(`skip ${style.styleId}`);
      continue;
    }

    const coverStyle = buildCoverStyle(style);
    console.log(`generate ${style.styleId}`);
    const result = await modelRouter.call(coverStyle, null);
    fs.writeFileSync(outputFile, result.imageBuffer);
    console.log(`saved ${outputFile}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
