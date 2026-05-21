const styles = [
  {
    styleId: 'milan-chibi-scrapbook',
    name: { zh: '米兰Chibi手帐', en: 'Milan Chibi Scrapbook' },
    categoryId: 'creative',
    priority: 130,
    isActive: true,
    version: '1.0.0',
    tags: ['Chibi', '旅行', '手帐', '涂鸦', '米兰', '可爱'],
    suitableFor: ['旅行照', '人像', '城市打卡', '小红书封面', '手帐拼贴'],
    coverImage: '',
    promptTemplate: {
      system: 'You are an expert photo editor. Edit the uploaded photo according to the instructions.',
      user: `Use the uploaded portrait photo as the main subject. Preserve the person's identity, facial features, hairstyle, outfit texture, and overall mood. Remove unrelated people and visual distractions around the main subject so the subject remains the clear center of the image.

Add multiple cute small Chibi-style "mini versions" of the main subject around the image. Each mini character should have an oversized head, bright expressive eyes, lively facial expressions, and should match the subject's hairstyle, hair color, makeup, and clothing style.

Show each mini version doing a different vacation activity in Milan, Italy, such as eating gelato in front of Duomo di Milano, riding a pink Vespa, drinking cappuccino at a cafe, shopping, eating pasta, taking photos with a camera, enjoying sunshine, and walking through romantic city streets.

Turn the whole image into a vintage scrapbook / travel diary collage. Use torn paper edges, masking tape, layered photo panels, warm brown paper texture, and soft vintage tones. Add playful hand-drawn doodles and handwritten notes in white and pink ink: arrows, stars, hearts, sparkles, sketch lines, tiny camera icons, flowers, sticker-like decorations.

Add cute handwritten Milan vacation phrases such as "Holiday in MILAN", "Duomo di Milano", "Gelato", "Ciao!", "Milan vibes", "La dolce vita", "Every corner is a postcard", and "Living my Italian dream". The text should look like real handwritten diary notes, mostly white and pink, integrated into the image without covering the main subject's face.

Overall mood: sweet, delicate, romantic, Xiaohongshu travel diary aesthetic, cute Chibi illustration blended with realistic portrait photography, high detail, soft warm light, visually rich but not messy.`,
      negativeHints: ['watermark', 'signature', 'logo', 'unrelated background people', 'garbled text', 'fake Chinese characters', 'bad typography', 'deformed face', 'bad hands'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1080x1350', quality: 'high' },
    updatedAt: '2026-05-21',
  },
  {
    styleId: 'minimal-diptych-sticker',
    name: { zh: '极简双联贴纸', en: 'Minimal Diptych Sticker' },
    categoryId: 'creative',
    priority: 120,
    isActive: true,
    version: '1.0.0',
    tags: ['极简', '贴纸', '双联', '概念艺术', '电影感'],
    suitableFor: ['城市风景', '建筑', '旅行照', '产品', '极简封面'],
    coverImage: '',
    promptTemplate: {
      system: 'You are an expert photo editor. Edit the uploaded photo according to the instructions.',
      user: `Transform the uploaded photo into a minimalist diptych concept artwork while preserving the original aspect ratio.

Use a clean two-part vertical composition. The upper half should have a highly saturated, pure, clean background color with no messy texture. In the exact center, place a highly detailed realistic cutout sticker extracted from the main subject of the photo. The sticker must have a crisp white border and a subtle drop shadow, as if it is physically pasted onto the background.

Below the sticker, add one short centered line of text. The text can be left blank if no theme is provided, or use a short theme phrase. Use a clean, elegant vintage typewriter serif font, restrained size, centered alignment, and generous whitespace.

The lower half should preserve the original photo as the main visual, keeping its composition, proportion, natural light, and realistic texture as much as possible. The boundary between the two sections should be clean and orderly, with a clear visual center.

Image style: full-frame camera photography, natural light, cinematic mood, slight nostalgia, clean premium design, balanced composition. Do not change the image ratio, do not add irrelevant elements, do not over-decorate, and do not let text cover the main subject.`,
      negativeHints: ['watermark', 'signature', 'logo', 'messy composition', 'bad typography', 'text artifacts', 'distorted sticker border', 'low quality'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1080x1350', quality: 'high' },
    updatedAt: '2026-05-21',
  },
  {
    styleId: 'aaa-game-landscape',
    name: { zh: '3A游戏景观', en: '3A Game Landscape' },
    categoryId: 'creative',
    priority: 110,
    isActive: true,
    version: '1.0.0',
    tags: ['3A游戏', 'CG', '风景', '虚幻引擎', 'HDR'],
    suitableFor: ['风景', '城市远景', '山水', '旅行照', '游戏场景'],
    coverImage: '',
    preserveIdentity: false,
    promptTemplate: {
      system: 'You are an expert environment art director. Edit the uploaded landscape photo according to the instructions.',
      user: `Transform the uploaded landscape photo into a premium 3A game CG environment render with Unreal Engine 5 level realism. Preserve the main terrain structure, viewpoint, landscape logic, spatial relationship, and important scene elements, but re-render the whole image as a high-end game environment.

Use cinematic lighting with extremely rich and realistic details. The overall image should be bright, clean, transparent, slightly high exposure, with natural high saturation and clear colors. The sky should be pure, clean, and transparent blue, with soft dimensional layered clouds.

Add clear directional sunlight, strong light-shadow contrast, and long shadows. Make visible volumetric light beams to increase depth. Use strong aerial perspective in the distance so mountains, city, rivers, vegetation, roads, and foreground rocks have distinct layers.

Ground, rocks, buildings, roofs, roads, and water surfaces should have subtle reflections and highlight points to enhance material quality, but the scene should not look overly wet. Use HDR imaging: luminous highlights without clipping, clean dark areas without gray haze.

Overall look: clean, refreshing, slightly glowing, sharp, realistic, premium high-end game CG quality. Do not make it cartoon, anime, painterly, low-resolution, muddy, gray, hazy, over-sharpened, or logically inconsistent with the original landscape.`,
      negativeHints: ['watermark', 'signature', 'logo', 'cartoon', 'anime', 'painterly', 'low resolution', 'muddy haze', 'gray shadows', 'over-sharpened', 'overly wet ground'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1920x1080', quality: 'high' },
    updatedAt: '2026-05-21',
  },
  {
    styleId: 'mini-me',
    name: { zh: 'Mini-Me手指小人', en: 'Mini-Me Finger Doll' },
    categoryId: 'creative',
    priority: 100,
    isActive: true,
    version: '1.0.0',
    tags: ['Mini-Me', 'Pixar', '创意', '个人IP'],
    suitableFor: ['个人IP', '头像', '创意', '社交媒体'],
    coverImage: '',
    promptTemplate: {
      system: 'You are an expert photo editor. Edit the uploaded photo according to the instructions.',
      user: `A photorealistic portrait of the subject holding a tiny 3D cartoon version of themselves between their fingers. The miniature character has an oversized head, expressive eyes, stylised hair, and a friendly pose, resembling a Pixar-style figure. Cinematic studio lighting, shallow depth of field, dark neutral background, whimsical and heartwarming mood, high resolution.`,
      negativeHints: ['watermark', 'signature'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1024x1024', quality: 'high' },
    updatedAt: '2026-05-14',
  },
  {
    styleId: 'manga-panel',
    name: { zh: '漫画分镜风', en: 'Manga Panel Layout' },
    categoryId: 'creative',
    priority: 90,
    isActive: true,
    version: '1.0.0',
    tags: ['漫画', '分镜', '日系', '故事'],
    suitableFor: ['故事', '日常', '创意', '二次元'],
    coverImage: '',
    promptTemplate: {
      system: 'You are an expert photo editor. Edit the uploaded photo according to the instructions.',
      user: `Transform this photo into a manga/comic book panel layout. Multiple panels telling a short visual story based on the image content. Clean black and white linework, screentone textures, speed lines where appropriate, speech bubbles with Japanese text. Classic manga page composition. 3:4 vertical.`,
      negativeHints: ['watermark', 'signature'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1080x1350', quality: 'high' },
    updatedAt: '2026-05-14',
  },
  {
    styleId: 'sticker-pack',
    name: { zh: '贴纸包风', en: 'Sticker Pack' },
    categoryId: 'creative',
    priority: 80,
    isActive: true,
    version: '1.0.0',
    tags: ['贴纸', '表情包', '可爱', '社交'],
    suitableFor: ['社交', '表情包', '聊天', '个性'],
    coverImage: '',
    promptTemplate: {
      system: 'You are an expert photo editor. Edit the uploaded photo according to the instructions.',
      user: `Design a sticker pack featuring the subject from this photo, displaying multiple emotions (happy, surprised, sleepy, excited, crying). Cute aesthetic with strong white outlines, transparent-style background. Each sticker is a separate pose/expression arranged in a grid. KakaoTalk/Line messenger sticker style.`,
      negativeHints: ['watermark', 'signature'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1080x1350', quality: 'high' },
    updatedAt: '2026-05-14',
  },
  {
    styleId: 'anti-ai',
    name: { zh: '反精致风', en: 'Anti-AI Raw' },
    categoryId: 'creative',
    priority: 70,
    isActive: true,
    version: '1.0.0',
    tags: ['反精致', '真实', '情绪', '朋友圈'],
    suitableFor: ['朋友圈', '情绪表达', '日常', '真实'],
    coverImage: '',
    promptTemplate: {
      system: 'You are an expert photo editor. Edit the uploaded photo according to the instructions.',
      user: `Deliberately degrade this photo to feel authentically imperfect. Add: heavy grain, slight motion blur, off-center framing, harsh on-camera flash, red-eye effect, light leaks at corners. Looks like a disposable camera shot from 1998 found in a shoebox. Anti-perfection, raw, human, emotional. No AI polish.`,
      negativeHints: ['watermark', 'signature'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1080x1350', quality: 'high' },
    updatedAt: '2026-05-14',
  },
];

module.exports = styles;
