# SnapDoodle 部署说明

## 当前项目结构

这个项目是基于微信小程序 + 云开发的结构，当前主要目录如下：

- `miniprogram/`：小程序前端
- `cloudfunctions/api`：主业务云函数
- `cloudfunctions/contentCheck`：图片内容安全检查
- `cloudfunctions/initDB`：数据库初始化

之前那些和现状不一致的方案文档已经删除，避免继续误导。

## 部署前准备

- 微信开发者工具
- 可用的小程序 AppID
- 已开通的云开发环境
- 如需本地安装云函数依赖，建议使用 Node.js 18+

## 项目配置

### 1. 小程序 AppID

把 `project.config.json` 里的 AppID 改成你自己的真实 AppID。

### 2. 云环境 ID

前端云开发初始化在这里：

- [miniprogram/utils/cloud.js](/C:/Users/qiyue/Desktop/snap-doodle/miniprogram/utils/cloud.js:1)

如果你使用的是别的云环境，需要先改这个文件里的 `CLOUD_ENV`，再重新编译。

## 云函数环境变量

在微信开发者工具里给 `cloudfunctions/api` 配置这些环境变量：

- `OPENAI_API_KEY`：必填
- `OPENAI_BASE_URL`：必填
- `OPENAI_IMAGE_MODEL`：可选，默认图片模型
- `QWEN_BASE_URL`：可选
- `QWEN_API_KEY`：可选

说明：

- `OPENAI_BASE_URL` 建议直接填服务基地址，不要额外假设代码会帮你自动修正路径。
- 如果部分风格走了其他模型服务，对应变量也要一起配好。

## 云函数部署步骤

在微信开发者工具里依次执行：

1. 上传并部署 `cloudfunctions/api`
2. 上传并部署 `cloudfunctions/contentCheck`
3. 上传并部署 `cloudfunctions/initDB`

如果工具提示“云端安装依赖”，直接选云端安装。

## 数据库初始化

部署完 `initDB` 后：

1. 打开微信开发者工具里的云开发控制台
2. 手动运行一次 `initDB`
3. 确认 `jobs` 集合和相关索引已经创建成功

## 风格封面图说明

当前前端支持云函数返回风格封面图：

- 如果 `coverImage` 或 `sampleImages` 返回的是 `cloud://` FileID，前端会通过 `wx.cloud.getTempFileURL` 转成可显示链接
- 如果没有远程图，就回退为轻量占位样式

所以大图资源应该放云存储，不要继续塞进小程序主包。

### 建议上传位置

这版代码已经按固定目录约定好了风格效果图位置：

- 云环境：`cloud1-d0ga0f2se408e0548`
- Bucket：`636c-cloud1-d0ga0f2se408e0548-1433314568`
- 云存储目录：`style-covers/`
- 命名规则：`{styleId}.jpg`

例如：

- `style-covers/doodle-travel.jpg`
- `style-covers/doodle-poetic.jpg`
- `style-covers/mini-me.jpg`

只要图片按这个规则上传到云存储，首页和结果页就会自动显示，不需要你再手动逐条填写 `coverImage`。

## 建议验收项

提审或上传前，建议至少检查这几项：

1. 在微信开发者工具里重新编译
2. 确认代码质量里不再报主包过大、图片资源过大的问题
3. 实测以下页面：
   - 创作页能正常拉取分类和风格卡片
   - 作品页能同时看到本地任务和云端历史
   - 结果页和详情页能正确解析云文件图片
4. 只要 `api` 云函数返回字段变了，就重新部署 `cloudfunctions/api`

## 当前这版的真实状态

现在项目已经对齐到下面这套实际运行方式：

- 风格元数据优先来自云函数
- 小程序主包保持轻量
- 风格预览图优先走微信云存储

后面如果再补文档，应该只写当前正在运行的真实结构，不要再写历史方案。
