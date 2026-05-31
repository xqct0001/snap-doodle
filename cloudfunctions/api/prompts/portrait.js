const styles = [
  {
    styleId: 'anime',
    name: { zh: '清爽动漫头像', en: 'Anime Portrait' },
    categoryId: 'portrait',
    priority: 100,
    isActive: true,
    version: '1.0.0',
    tags: ['动漫', '头像', '二次元', '社交'],
    suitableFor: ['头像', '社交', '人物照'],
    coverImage: '',
    promptTemplate: {
      system: 'You are an expert photo editor. Edit the uploaded photo according to the instructions.',
      user: `Convert the uploaded image into a clean anime-style portrait while preserving the person's recognizable facial structure, hairstyle, expression, and outfit colors. Use crisp linework, soft cel shading, expressive eyes with natural highlights, dynamic hair details, and a simple atmospheric background that matches the original photo mood. Keep it polished for a social avatar, not overcomplicated, and do not imitate any specific copyrighted character or studio.`,
      negativeHints: ['watermark', 'signature'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1920x1080', quality: 'high' },
    updatedAt: '2026-05-14',
  },
  {
    styleId: 'manga-aura-portrait',
    name: { zh: '漫画蓝光人像', en: 'Manga Aura Portrait' },
    categoryId: 'portrait',
    priority: 125,
    isActive: true,
    version: '1.0.0',
    tags: ['漫画', '日系', '人像', '蓝光', '海报'],
    suitableFor: ['人像', '头像', '社交海报', '二次元'],
    coverImage: '',
    promptTemplate: {
      system: 'You are an expert portrait photo editor and manga poster art director. Edit the uploaded photo according to the instructions.',
      user: `Create a trendy portrait that blends a real person with a 2D anime and Japanese manga poster aesthetic. Preserve the real person's identity, facial features, face shape, hairstyle, skin texture, expression, and overall vibe from the source image.

Place the person in the foreground in a half-body close-up composition. The body is slightly turned while the head gently faces the camera. The expression should feel calm, cool, and slightly melancholic. Keep the styling clean and understated, with simple dark clothing or clothing that harmonizes with the source photo. A subtle black ribbon hair accessory is allowed only when it looks natural and does not cover the face.

Behind the person, create one giant original black-and-white manga character face filling most of the background as the main visual focus. The manga face may be female or male, with black hair, detailed clean line art, and bright purple anime eyes. Around the image edges and upper area, add a small controlled amount of black-and-white manga panels, manga portraits, panel borders, and comic page elements. Keep the composition clean so these smaller panels support the giant manga face rather than overpowering it.

Keep the background mostly monochrome with a black-and-white manga print look. The key color effect is a cool electric blue glow around the real person only: soft blue rim light, a restrained blue aura, and subtle glowing particles concentrated around the subject's hair, outline, shoulders, and body edges. Make it feel like the person is stepping out of the manga world. Do not let the blue light flood the entire background.

Overall style: realistic human portrait in front of a giant manga face, anime fusion aesthetic, Japanese manga poster style, monochrome manga background, purple anime eyes, blue glow around the subject, cinematic high-contrast lighting, clear hair strands, realistic skin texture, dreamy stylish atmosphere, ultra detailed, masterpiece quality. Do not use copyrighted characters or readable dialogue text; speech bubbles should be blank, abstract, or decorative only.`,
      negativeHints: ['watermark', 'signature', 'logo', 'copyrighted character', 'fake Japanese text', 'readable dialogue', 'messy manga panels', 'blue background wash', 'changed identity', 'distorted face', 'plastic skin'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1080x1350', quality: 'high' },
    updatedAt: '2026-05-24',
  },
  {
    styleId: 'pixel-art',
    name: { zh: '像素画风', en: 'Pixel Art' },
    categoryId: 'portrait',
    priority: 80,
    isActive: true,
    version: '1.0.1',
    tags: ['像素', '游戏', '复古', '趣味'],
    suitableFor: ['头像', '游戏素材', '趣味'],
    coverImage: '',
    promptTemplate: {
      system: 'You are an expert pixel-art game artist. Redraw the uploaded image according to the instructions.',
      user: `Redraw the uploaded photo as authentic handcrafted pixel art, not a smooth illustration with a pixel filter. Preserve the subject's recognizable silhouette, pose, hairstyle, outfit colors, and key facial expression through simplified pixel shapes.

Use a true 16-bit retro game look: low-resolution block construction, visible square pixels, crisp hard edges, no anti-aliasing, no soft brush strokes, no airbrushed gradients. Build the face, hair, clothing, props, and background with deliberate pixel clusters, stepped outlines, limited color palette, and pixel-level highlights and shadows.

Make it feel like a polished retro RPG or arcade character scene: readable character sprite, compact scenic background, saturated but controlled colors, clear foreground/background separation, nostalgic game-screen atmosphere. Keep the final image charming, clean, and intentionally pixelated; avoid photorealistic skin, anime painting, 3D rendering, watercolor, oil-paint texture, blurred pixels, or high-resolution digital illustration.`,
      negativeHints: ['watermark', 'signature', 'logo', 'smooth digital painting', 'anime painting', '3D render', 'photorealistic skin', 'soft brush strokes', 'airbrushed gradients', 'anti-aliased edges', 'mosaic filter', 'blurred pixels', 'high-resolution illustration'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1080x1350', quality: 'high' },
    updatedAt: '2026-05-25',
  },
  {
    styleId: 'ms-paint',
    name: { zh: '灵魂画手热梗', en: 'MS Paint Disaster' },
    categoryId: 'portrait',
    priority: 90,
    isActive: true,
    version: '1.0.0',
    tags: ['恶搞', '灵魂画手', '表情包', '热梗'],
    suitableFor: ['恶搞', '表情包', '朋友圈'],
    coverImage: '',
    promptTemplate: {
      system: 'You are an expert photo editor. Edit the uploaded photo according to the instructions.',
      user: `Redraw this photo as a deliberately clumsy, low-skill mouse doodle, like someone recreated it in MS Paint in 30 seconds. Preserve the core subject and recognizable silhouette, but use awkward uneven lines, flat colors, crooked shapes, weird proportions, and a plain white background. The result should be hilariously bad on purpose, meme-ready, and clearly hand-drawn rather than polished AI art.`,
      negativeHints: ['watermark', 'signature'],
    },
    modelPrefer: 'gpt-image-2',
    params: { size: '1080x1350', quality: 'high' },
    updatedAt: '2026-05-14',
  },
];

module.exports = styles;
