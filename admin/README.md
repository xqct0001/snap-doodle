# SnapDoodle 管理后台

这是部署到 CloudBase 静态托管的电脑网页后台。页面通过 HTTP 管理接口访问云函数 `api`，只走 `action: admin`，不会开放小程序用户侧接口。

## 模块

- 总览：用户、生成、额度、订单和风格热度概览。
- 灵感卡：分类、灵感卡、封面、示例图、Prompt、模型参数和发布；支持上传预览图和提示词后由 AI 自动生成可编辑草稿。
- 用户：用户查询、额度状态、最近生成、最近流水。
- 额度流水：查看初始化、消耗、退款、恢复和后台调整记录。
- 生成记录：按用户、状态、风格查询文生图/图生图任务。
- 支付/套餐：套餐、订单草稿、支付事件集合预留；当前不创建真实微信支付单。
- 模型管理：集中维护图片生成供应商的 Base URL、API Key、默认图片模型、AI 建卡模型和可选模型；支持从 `/v1/models` 自动拉取模型，Key 只保存在云函数端。
- AI 分析：风格生成、模型使用、状态分布统计；`runStyleAiAnalysis` 已预留为后续模型分析入口。
- 审计：后台写操作日志。

## 使用

1. 部署 `api` 云函数，并配置环境变量 `SNAPDOODLE_ADMIN_TOKEN`。
2. 确保 `api` 有 HTTP 访问服务，路径为 `snapdoodle-admin-api`。
3. 初始化数据库集合：

   ```powershell
   tcb fn deploy initDB --force -e cloud1-d0ga0f2se408e0548
   tcb fn invoke initDB -e cloud1-d0ga0f2se408e0548
   ```

4. 部署后台静态文件：

   ```powershell
   tcb hosting deploy admin snapdoodle-admin -e cloud1-d0ga0f2se408e0548
   ```

5. 打开 `/snapdoodle-admin/index.html`，填写接口地址和管理令牌。

## 兼容策略

小程序和生图云函数继续优先读取后台发布版灵感卡。没有发布版、发布版缺失某个 `styleId`，或数据库暂时不可用时，会继续回退到 `cloudfunctions/api/prompts` 的代码版灵感卡。

如需把后台已发布目录同步成本地小程序兜底文件，运行：

```powershell
node scripts/syncPublishedStyleCatalog.js
```

调试草稿时可运行：

```powershell
node scripts/syncPublishedStyleCatalog.js --draft
```

## 图片资源策略

后台上传的封面图和效果图会写入 CloudBase 云存储，数据库只保存 `cloud://` fileID。小程序包内不新增这些图片资源，避免主包体积增长和微信开发者工具代码质量审查风险。

## 模型供应商策略

后台的“模型管理”会把供应商写入 `modelProviders` 集合。运行时优先读取当前启用供应商；没有可用后台配置时，继续回退到云函数环境变量 `CODEX_IMAGE_BASE_URL`、`CODEX_IMAGE_API_KEY`、`CODEX_IMAGE_MODEL`。列表接口和小程序端不会返回明文 API Key。

模型拉取逻辑：

- `/v1/models/image`：优先作为小程序图片生成模型列表。
- `/v1/models`：作为全部模型缓存，并用于选择后台 AI 建卡模型。
- 如果当前模型不支持图片理解，AI 建卡会自动退回到提示词解析，但仍会上传并绑定预览图。
