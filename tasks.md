# 实现任务清单

## 阶段 1：扩展基础

- [ ] 删除示例 `helloWorld` 命令和默认提示。
- [ ] 在 `package.json` 中注册五个 COS 命令及 `onCommand` 激活事件。
- [ ] 添加图片扩展名、最大文件大小和配置存储键常量。

## 阶段 2：配置管理

- [ ] 定义 COS 配置、凭据和图片 Object 类型。
- [ ] 实现配置列表的新增、编辑、删除和当前配置切换。
- [ ] 使用 `SecretStorage` 保存和读取 SecretId/SecretKey。
- [ ] 使用 `globalState` 保存非敏感配置和当前配置 ID。
- [ ] 实现当前配置连通性和列表权限测试。
- [ ] 配置删除时清理关联 SecretStorage 数据。

## 阶段 3：COS 服务

- [ ] 封装 COS 客户端创建逻辑，统一传入 Region、SecretId、SecretKey。
- [ ] 实现单图片 `putObject`，使用文件流上传并返回 Object Key。
- [ ] 实现 `getBucket` 分页查询。
- [ ] 按扩展名过滤图片 Object，并映射为 UI 所需数据。
- [ ] 统一处理鉴权、网络、超时和 COS 错误。

## 阶段 4：VS Code 交互

- [ ] 实现单文件图片选择、校验、上传进度和成功提示。
- [ ] 实现图片 Object 的 QuickPick/TreeView 展示。
- [ ] 支持复制 Object Key 和对象 URL。
- [ ] 处理未配置、取消操作和空列表状态。
- [ ] 确保日志和错误消息不泄漏密钥或签名。

## 阶段 5：验证与发布准备

- [ ] 增加服务层和配置层测试，覆盖正常及异常路径。
- [ ] 执行 `pnpm run check-types`、`pnpm run lint`、`pnpm run compile`。
- [ ] 更新 README 的功能、配置、权限和使用说明。
- [ ] 验证 VSIX 中不包含本地密钥、测试文件和不必要的开发产物。
