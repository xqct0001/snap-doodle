const styles = [
  {
    styleId: 'milan-chibi-scrapbook',
    name: { zh: '米兰Chibi手帐', en: 'Milan Chibi Scrapbook' },
    categoryId: 'creative',
    priority: 130,
    isActive: false,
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
    isActive: false,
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
    name: { zh: '3A游戏概念场景', en: '3A Game Landscape' },
    categoryId: 'creative',
    priority: 110,
    isActive: true,
    version: '1.0.1',
    tags: ['3A游戏', 'CG', '风景', '概念场景', 'HDR'],
    suitableFor: ['风景', '城市远景', '山水', '旅行照', '游戏场景'],
    coverImage: '',
    preserveIdentity: false,
    promptTemplate: {
      system: 'You are an expert environment art director. Edit the uploaded landscape photo according to the instructions.',
      user: `Transform the uploaded landscape photo into a premium 3A game concept environment render. Preserve the main terrain structure, viewpoint, landscape logic, spatial relationship, and important scene elements, but re-render the whole image as a high-end game environment.

Use cinematic lighting with rich realistic details. The overall image should be bright, clean, slightly high exposure, with natural saturation and clear colors. The sky should be pure and transparent blue, with soft dimensional layered clouds.

Add clear directional sunlight, strong light-shadow contrast, and long shadows. Make visible volumetric light beams to increase depth. Use strong aerial perspective in the distance so mountains, city, rivers, vegetation, roads, and foreground rocks have distinct layers.

Ground, rocks, buildings, roofs, roads, and water surfaces should have subtle reflections and highlight points to enhance material quality, but the scene should not look overly wet. Use HDR imaging: luminous highlights without clipping, clean dark areas without gray haze.

Overall look: clean, refreshing, slightly glowing, sharp, realistic, premium game concept quality. Do not make it cartoon, anime, painterly, low-resolution, muddy, gray, hazy, over-sharpened, or logically inconsistent with the original landscape.`,
      negativeHints: ['watermark', 'signature', 'logo', 'cartoon', 'anime', 'painterly', 'low resolution', 'muddy haze', 'gray shadows', 'over-sharpened', 'overly wet ground'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1920x1080', quality: 'high' },
    updatedAt: '2026-05-24',
  },
  {
    styleId: 'mini-me',
    name: { zh: 'Mini-Me手指小人', en: 'Mini-Me Finger Doll' },
    categoryId: 'toy',
    priority: 80,
    isActive: true,
    version: '1.0.0',
    tags: ['Mini-Me', '3D卡通', '创意', '个人IP'],
    suitableFor: ['个人IP', '头像', '创意', '社交媒体'],
    coverImage: '',
    promptTemplate: {
      system: 'You are an expert photo editor. Edit the uploaded photo according to the instructions.',
      user: `Create a photorealistic portrait where the subject holds a tiny 3D cartoon mini-version of themselves between their fingers. Preserve the real subject's identity, face, hairstyle, and expression. The miniature character should echo the subject's hairstyle, outfit colors, and key features, with an oversized head, expressive eyes, and a friendly pose. Use cinematic studio lighting, shallow depth of field, a clean neutral background, and a whimsical heartwarming mood. Make the hand interaction believable and anatomically correct.`,
      negativeHints: ['watermark', 'signature', 'extra fingers', 'bad hand contact', 'different identity', 'toy hiding face'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1024x1024', quality: 'high' },
    updatedAt: '2026-05-14',
  },
  {
    styleId: 'manga-panel',
    name: { zh: '漫画分镜叙事', en: 'Manga Panel Layout' },
    categoryId: 'portrait',
    priority: 110,
    isActive: true,
    version: '1.0.0',
    tags: ['漫画', '分镜', '日系', '故事'],
    suitableFor: ['故事', '日常', '创意', '二次元'],
    coverImage: '',
    promptTemplate: {
      system: 'You are an expert photo editor. Edit the uploaded photo according to the instructions.',
      user: `Transform the uploaded photo into a clean manga/comic panel layout. Build 3 to 5 panels that tell a simple visual moment inspired by the image content. Keep the main subject recognizable across panels. Use crisp black-and-white linework, screentone textures, expressive close-ups, dramatic crops, speed lines only where useful, and strong panel rhythm. Speech bubbles may contain very short decorative sound effects, but avoid long readable paragraphs.`,
      negativeHints: ['watermark', 'signature', 'fake Japanese text', 'messy panel layout', 'unrecognizable character'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1080x1350', quality: 'high' },
    updatedAt: '2026-05-14',
  },
  {
    styleId: 'sticker-pack',
    name: { zh: '表情贴纸包', en: 'Sticker Pack' },
    categoryId: 'toy',
    priority: 90,
    isActive: true,
    version: '1.0.0',
    tags: ['贴纸', '表情包', 'Chibi', '社交'],
    suitableFor: ['社交', '表情包', '聊天头像', '朋友合照'],
    coverImage: '',
    promptTemplate: {
      system: 'You are an expert photo editor. Edit the uploaded photo according to the instructions.',
      user: `Design a cute social sticker pack featuring the subject from the uploaded photo. Create multiple separate sticker poses and expressions in a clean grid: happy, surprised, sleepy, excited, annoyed, and crying. Each sticker should preserve the subject's recognizable hairstyle, face features, outfit colors, and personality. Use strong white outlines, soft shadows, rounded sticker edges, and a light transparent-style background. Keep the layout tidy and each sticker clearly separated.`,
      negativeHints: ['watermark', 'signature', 'messy grid', 'duplicated broken face', 'unrecognizable subject', 'brand logos'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1080x1350', quality: 'high' },
    updatedAt: '2026-05-14',
  },
  {
    styleId: 'color-doodle-portrait',
    name: { zh: '彩绘涂鸦头像', en: 'Color Sketch Doodle Portrait' },
    categoryId: 'portrait',
    priority: 95,
    isActive: true,
    version: '1.0.0',
    tags: ['涂鸦', '彩绘', '头像', '手绘', '活泼'],
    suitableFor: ['头像', '人物照', '社交分享', '朋友圈'],
    coverImage: '',
    promptTemplate: {
      system: 'You are an expert portrait illustration editor. Edit the uploaded photo according to the instructions.',
      user: `Transform the uploaded portrait into a lively colorful hand-drawn doodle portrait while preserving the subject's recognizable face shape, hairstyle, expression, outfit colors, and overall personality.

Use loose black sketch lines, visible marker or colored-pencil texture, bright playful color blocks, light scribbles, small hand-drawn accents, and an expressive social-avatar composition. The result should feel intentionally handmade, energetic, and charming, like a stylish illustrated doodle created from the photo, not a realistic photo and not a deliberately ugly MS Paint meme.

Keep the face appealing and recognizable. Use a colorful sketchbook or poster-like background with abstract doodle marks, but do not add readable text, logos, watermarks, or complex collage typography.`,
      negativeHints: ['watermark', 'signature', 'logo', 'readable text', 'ugly MS Paint', 'plain white meme background', 'unrecognizable face', 'distorted facial features'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1080x1350', quality: 'high' },
    updatedAt: '2026-05-24',
  },
  {
    styleId: 'anti-ai',
    name: { zh: '反精致闪光片', en: 'Anti-AI Raw' },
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
