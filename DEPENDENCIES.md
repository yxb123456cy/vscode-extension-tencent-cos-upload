# NPM 依赖清单

## 需要新增的运行时依赖

| 包名 | 建议版本 | 用途 |
| --- | --- | --- |
| `cos-nodejs-sdk-v5` | `^2.15.0` | 腾讯云 COS 的 Node.js SDK，提供 `putObject`、`getBucket` 等 API |

安装命令：

```bash
pnpm add cos-nodejs-sdk-v5
```

## 当前已有的开发依赖

| 包名 | 用途 |
| --- | --- |
| `@types/vscode` | VS Code Extension API 类型 |
| `@types/node` | Node.js 类型 |
| `typescript` | TypeScript 编译与类型检查 |
| `esbuild` | 扩展打包 |
| `eslint` | 代码检查 |
| `typescript-eslint` | TypeScript ESLint 支持 |
| `npm-run-all` | 并行开发脚本 |
| `@vscode/test-cli` | VS Code 测试命令 |
| `@vscode/test-electron` | VS Code 扩展集成测试 |
| `@types/mocha` | Mocha 测试类型 |

## 不需要新增的依赖

- 文件选择、提示框、QuickPick、TreeView、剪贴板和外部链接使用 VS Code API。
- 文件读取、路径处理和扩展名判断使用 Node.js 内置模块 `fs`、`path`，不需要 ` multer`、`axios` 或 `mime`。
- 配置安全存储使用 VS Code `SecretStorage`，不需要额外加密库。
- 不建议为了当前三个功能引入 Webview 框架、状态管理库或图片处理库。

## 依赖与安全说明

- `cos-nodejs-sdk-v5` 只在扩展宿主进程使用，不能被 Webview 直接加载。
- 安装后应提交 `package.json` 和 `pnpm-lock.yaml` 的变更。
- SecretId、SecretKey 不得进入 `package.json`、源码、日志、测试快照或示例配置文件。
- 若后续需要私有图片预览，再评估 SDK 签名 URL 能力，不要直接增加公开访问权限。
