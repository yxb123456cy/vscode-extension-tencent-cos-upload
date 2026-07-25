# Agents Guide

## 项目目标

`tencent-cos-upload` 是一个仅面向图片文件的 VS Code 扩展，当前阶段只实现以下能力：

1. 单个图片文件上传到腾讯云 COS。
2. COS 存储配置的新增、编辑、删除、切换与测试。
3. 获取当前配置 `Bucket` 中的图片类型 `Object`，并在 VS Code 中展示和打开。

## 开发约束

- 使用 TypeScript、VS Code Extension API 和 `cos-nodejs-sdk-v5`。
- COS 请求只能在扩展宿主进程执行，不能在 Webview 或前端暴露密钥。
- 仅允许常见图片扩展名：`.png`、`.jpg`、`.jpeg`、`.gif`、`.webp`、`.bmp`、`.svg`、`.ico`。
- 上传前校验文件存在、扩展名和文件大小；默认不支持批量上传、文件夹上传和非图片文件。
- SecretId、SecretKey 等敏感信息必须写入 VS Code `SecretStorage`，不得写入 `globalState`、日志、源码或 Markdown 示例。
- 所有用户可见错误使用明确的中文提示；日志不得输出密钥、完整签名或敏感配置。
- 保持最小实现，不提前引入账户管理、图片处理、CDN 管理等范围外功能。

## 推荐工作方式

1. 先更新 `design.md` 和 `tasks.md`，再实现代码。
2. 将 COS 调用封装在独立服务中，UI/命令只负责交互和参数编排。
3. 每个命令都处理取消操作、网络异常、权限错误和空结果。
4. 配置变更后清理 COS 客户端缓存，避免继续使用旧配置。
5. 修改后执行 `pnpm run check-types`、`pnpm run lint` 和 `pnpm run compile`。

## 代码边界

- `src/extension.ts`：激活扩展、注册命令、组织 VS Code 交互。
- `src/services/cosService.ts`：COS 客户端创建、上传、查询 Object。
- `src/services/configService.ts`：配置元数据与 `SecretStorage` 读写。
- `src/types.ts`：配置、图片 Object 和服务层类型。

以上文件名是建议边界；若实现时采用不同拆分，必须保持相同职责隔离。
