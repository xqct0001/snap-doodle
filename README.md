# SnapDoodle

SnapDoodle 是一个基于微信小程序和 CloudBase 云开发的 AI 图片生成项目。当前代码包含小程序前端、业务云函数、后台管理页、风格目录、模型供应商配置、生成记录、额度系统、上传票据和过期媒体清理。

## 目录结构

- `miniprogram/`：微信小程序前端。
- `cloudfunctions/api/`：主业务云函数，包含登录、生成、历史、额度、后台管理、模型供应商和风格管理。
- `cloudfunctions/contentCheck/`：图片内容安全检查云函数。
- `cloudfunctions/initDB/`：数据库集合和索引初始化云函数。
- `cloudfunctions/cleanupExpiredMedia/`：过期云存储媒体清理云函数。
- `admin/`：后台管理静态页。
- `scripts/`：资源生成、同步和测试脚本。
- `docs/`：项目辅助文档。
- `DEPLOY.md`：部署和验收说明。

## 本地准备

需要准备：

- 微信开发者工具
- 已开通云开发的微信小程序 AppID
- Node.js 18 或更高版本
- CloudBase 环境

不要提交真实密钥。本仓库忽略以下本地配置：

- `cloudbaserc.json`
- `project.private.config.json`
- `cloudfunctions/*/config.json`
- `.env*`

`cloudfunctions/api/config.example.json` 是示例模板，复制后在本地或 CloudBase 环境变量中填写真实值。

## 关键环境变量

`cloudfunctions/api` 至少需要这些环境变量：

- `SNAPDOODLE_ADMIN_TOKEN`：后台管理令牌，必须使用强随机值。
- `SNAPDOODLE_ADMIN_ALLOWED_ORIGINS`：允许访问后台 HTTP API 的后台页面来源，多个来源用逗号分隔。
- `CODEX_IMAGE_BASE_URL`：图片生成模型上游地址，生产环境应使用 HTTPS。
- `CODEX_IMAGE_API_KEY`：图片生成模型 API Key。
- `CODEX_IMAGE_MODEL`：默认图片生成模型。
- `OPENAI_BASE_URL`、`OPENAI_API_KEY`：兼容 OpenAI 接口的备用模型配置。
- `MODEL_PROVIDER_SECRET`：后台保存模型供应商密钥时使用的稳定加密材料，建议上线前配置。

默认禁止明文 HTTP 模型上游。如果确实需要在内网临时使用 HTTP，需要显式设置：

```text
SNAPDOODLE_ALLOW_INSECURE_MODEL_UPSTREAM=true
```

公开环境不建议开启这个开关。

## 运行和测试

项目当前使用直接 Node 脚本测试。常用检查：

```powershell
node cloudfunctions/api/tests/generateUploadTicket.test.js
node cloudfunctions/api/tests/indexCors.test.js
node cloudfunctions/api/tests/generationAdapters.test.js
node cloudfunctions/api/tests/generationProfileStore.test.js
node cloudfunctions/api/tests/getCreationConfig.test.js
node admin/tests/adminRuntime.test.js
node scripts/tests/styleCoverAssets.test.js
node scripts/tests/wechatProjectConfig.test.js
```

## 部署步骤

1. 在微信开发者工具中导入项目。
2. 设置 `project.config.json` 中的小程序 AppID。
3. 配置 CloudBase 环境变量，不要把真实配置写入 Git。
4. 上传并部署云函数：
   - `cloudfunctions/initDB`
   - `cloudfunctions/contentCheck`
   - `cloudfunctions/api`
   - `cloudfunctions/cleanupExpiredMedia`
5. 手动运行一次 `initDB` 初始化集合和索引。
6. 部署 `admin/` 静态后台页面，并把后台域名加入 `SNAPDOODLE_ADMIN_ALLOWED_ORIGINS`。
7. 在微信开发者工具中重新编译小程序并做质量检查。

## 安全说明

当前仓库按公开仓库处理：

- 不提交真实 API Key、后台 token、CloudBase 配置或 DevTools 私有配置。
- 后台 token 只保存在浏览器 `sessionStorage`，不会长期写入 `localStorage`。
- 后台 HTTP CORS 只允许配置过的来源。
- 上传票据必须是 `PENDING` 且会被一次性消费。
- 生成前置步骤失败时会把任务标记为 `FAILED`，避免留下卡住的 `PROCESSING` 任务。

上线前仍建议完成：密钥轮换、CloudBase 数据库权限复核、日志脱敏、内容审核 fail-closed、异步生成队列、支付闭环和后台 RBAC。
