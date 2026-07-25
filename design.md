# Tencent COS Upload 设计方案

## 1. 范围

第一阶段只支持图片的单文件上传、COS 配置管理和图片 Object 获取。暂不实现批量上传、文件夹上传、删除 Object、分享链接管理、图片压缩和 CDN 配置。

## 2. 用户流程

### 2.1 配置 COS

用户执行“管理 COS 配置”命令，依次输入配置名称、SecretId、SecretKey、Region、Bucket，以及可选的默认 Object 前缀。SecretKey 使用密码输入框。配置名称、Region、Bucket 和前缀保存到 `globalState`；SecretId 和 SecretKey 保存到 `SecretStorage`。用户可以选择已有配置作为当前配置，并通过“测试当前 COS 配置”验证权限。

### 2.2 单个图片上传

用户执行“上传图片到 COS”，通过文件选择器选择一个本地文件。扩展检查图片扩展名和文件大小，使用当前配置创建 COS 客户端，生成 Object Key（默认前缀 + 文件名；重名策略默认覆盖），调用 `putObject` 上传。成功后展示 Object Key 和可复制的访问地址；默认不生成公开权限，访问地址是否可访问取决于 Bucket 权限或后续授权机制。

### 2.3 获取图片 Object

用户执行“浏览 COS 图片”，输入或选择 Object 前缀后调用 `getBucket` 分页获取对象列表。按 Object Key 的扩展名过滤图片，仅展示文件名、大小、更新时间和 Key。用户可复制 Key/URL；对可访问对象可使用 VS Code `open` 打开 URL。无对象时显示空状态，分页通过 `NextMarker` 继续查询。

## 3. VS Code 命令

建议贡献以下命令：

- `tencent-cos-upload.configureCos`：新增或更新 COS 配置。
- `tencent-cos-upload.selectCosConfig`：切换当前配置。
- `tencent-cos-upload.testCosConfig`：测试当前配置。
- `tencent-cos-upload.uploadImage`：选择并上传单个图片。
- `tencent-cos-upload.listImages`：获取并展示当前 Bucket 的图片 Object。

激活事件使用 `onCommand:<commandId>`，不使用无条件启动激活。

## 4. 数据与安全

```text
globalState:
  cos.configs: [{ id, name, region, bucket, prefix? }]
  cos.activeConfigId: string

SecretStorage:
  cos.secret.<configId>: { secretId, secretKey }
```

- `Bucket` 按腾讯云格式保存，例如 `example-1250000000`，不在代码中拼接固定账号。
- 请求参数由服务层统一构造，禁止把 SecretKey 作为普通配置或命令参数传递。
- SDK 使用临时客户端实例或按配置缓存实例；配置删除时同步删除对应密钥。
- 默认不执行 `PutObject` ACL 修改，避免意外公开图片。

## 5. 错误处理

- 未配置：提示先完成 COS 配置。
- 用户取消：静默结束，不显示错误。
- 非图片：提示支持的扩展名。
- 鉴权失败：提示检查 SecretId、SecretKey、Region、Bucket 和权限。
- 网络/超时：提示重试，并记录不含敏感信息的诊断日志。
- Object 列表分页失败：保留已获取结果并提示失败原因。

## 6. 权限建议

使用最小权限 CAM 策略：上传需要目标 Bucket 的 `name/cos:PutObject`；列表需要 `name/cos:GetBucket`；如需打开私有对象，后续应增加临时签名 URL，而不是将 Bucket 设为公有读。

## 7. 测试重点

覆盖图片扩展名过滤、取消选择、空配置、SecretStorage 读写、客户端参数、上传参数、列表分页、Object 过滤、鉴权失败和网络异常。COS 网络调用应通过服务接口或依赖注入进行隔离，便于单元测试。
