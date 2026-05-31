# SnapDoodle 生图提示词位置记录

记录时间：2026-05-21

## 结论

当前小程序真正用于生成图片的提示词在云函数 `cloudfunctions/api/prompts/` 目录里，前端小程序主要负责选择风格、上传图片、展示结果，不负责拼接最终生图 prompt。

## 风格 Prompt 源文件

每个文件是一组风格配置，核心字段是 `promptTemplate`：

- `cloudfunctions/api/prompts/doodle.js`
- `cloudfunctions/api/prompts/film.js`
- `cloudfunctions/api/prompts/toy.js`
- `cloudfunctions/api/prompts/portrait.js`
- `cloudfunctions/api/prompts/magazine.js`
- `cloudfunctions/api/prompts/infographic.js`
- `cloudfunctions/api/prompts/creative.js`

每个风格大致结构：

```js
{
  styleId: 'doodle-travel',
  name: { zh: '旅行日记涂鸦', en: 'Travel Doodle Diary' },
  categoryId: 'doodle',
  promptTemplate: {
    system: 'You are an expert photo editor. Edit the uploaded photo according to the instructions.',
    user: `...具体风格提示词...`,
    negativeHints: ['watermark', 'signature'],
  },
  modelPrefer: 'gpt-image-2',
  params: { size: '1080x1350', quality: 'high' },
}
```

## Prompt 归一化位置

文件：`cloudfunctions/api/prompts/index.js`

关键逻辑：

- 引入所有风格文件。
- 通过 `normalizePromptTemplate(style)` 保证每个风格都有 `system`、`user`、`negativeHints`。
- 通过 `getStyle(styleId)` 按风格 ID 返回完整风格配置。
- 通过 `getDisplayCatalog()` 输出给前端展示用的风格目录。

## 最终 Prompt 拼接位置

文件：`cloudfunctions/api/modelRouter.js`

关键函数：`buildPrompt(style, hasInputImage)`

最终发给模型的 prompt 不是只使用 `promptTemplate.user`，而是拼接了：

```text
system prompt

Edit the uploaded image according to the target style.

Identity preservation:
- Preserve the person's identity, facial features, face shape, hairstyle, age impression, skin texture, and natural expression.
- Do not turn the person into another person.
- Do not distort the face, eyes, hands, or body.
- Avoid plastic skin, excessive beautification, and unnatural facial changes.

Allowed changes:
- Outfit, background, lighting, color grading, composition, camera style, and artistic rendering.

Text rule:
{根据 allowText 决定是否允许文字}

Target style:
{promptTemplate.user}

Avoid:
watermark, signature, logo, changed identity, distorted face, distorted eyes, malformed hands, extra fingers, plastic skin, over-smoothed skin, low quality, {style negativeHints}
```

## 生图调用链

1. 前端选择风格并创建任务：
   - `miniprogram/pages/index/index.js`
   - `miniprogram/utils/api.js`

2. 前端调用云函数：
   - `miniprogram/utils/api.js`
   - `generate(styleId, imageFileId, clientJobId)`

3. 云函数生成入口：
   - `cloudfunctions/api/handlers/generate.js`
   - 从参数取 `styleId`
   - 调用 `prompts.getStyle(styleId)`
   - 下载原图
   - 调用 `modelRouter.call(style, inputImage)`

4. 模型路由：
   - `cloudfunctions/api/modelRouter.js`
   - 有上传图时走 `/images/edits`
   - 无上传图时走 `/images/generations`

## 前端风格目录

文件：`miniprogram/utils/styleCatalog.js`

这个文件是前端展示用目录，不是源 prompt。它由脚本生成：

- `scripts/exportStyleCatalog.js`

源头仍然是：

- `cloudfunctions/api/prompts/`

后续如果修改风格名称、描述、展示字段，需要重新运行导出脚本同步前端目录。

## 预览封面生成脚本

文件：`scripts/generateStylePreviewImages.js`

这个脚本用于生成风格封面图，不是用户实际上传图片后的生图 prompt。它内部有单独的 `STYLE_SCENES` 和 `buildCoverStyle(style)`，用于给风格库生成预览封面。

## 后续替换提示词时的正确位置

如果要替换小程序实际生图效果，优先改：

- `cloudfunctions/api/prompts/*.js` 里的 `promptTemplate.user`
- 必要时调整 `modelPrefer`
- 必要时调整 `params.size`、`params.quality`
- 如需控制文字，检查 `cloudfunctions/api/prompts/metadata.js` 里的 `allowText`

改完后再根据需要执行：

```powershell
node scripts/exportStyleCatalog.js
```

这样前端展示目录会重新从后端 prompt manifest 导出。
