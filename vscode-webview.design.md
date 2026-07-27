可以采用下面的架构：

```text
VS Code Activity Bar
        ↓ 点击扩展图标
Sidebar Webview View
        ↓ postMessage
Extension Host
        ↓
COS SDK / SecretStorage / VS Code API
```

核心原则：

- Vue 只负责界面和交互。
- COS SDK、密钥、文件系统和 VS Code API 只运行在扩展宿主进程。
- WebView 不直接访问 COS，也不接触 `SecretKey`。
- WebView 与扩展通过 `postMessage` 双向通信。
- 侧边栏使用 `WebviewViewProvider`，不需要每次打开新窗口。

---

# 一、在侧边栏显示扩展图标

VS Code 的侧边栏通常分为两个部分：

```text
Activity Bar
    └── 扩展图标

Primary Sidebar
    └── WebView 页面
```

可以通过 `package.json` 中的三个贡献点实现：

- `viewsContainers.activitybar`
- `views`
- `viewsWelcome`

## `package.json` 示例

```1:45:examples/package.json
{
  "activationEvents": [
    "onView:tencentCosUpload.sidebar"
  ],
  "main": "./dist/extension.js",
  "contributes": {
    "viewsContainers": {
      "activitybar": [
        {
          "id": "tencentCosUpload",
          "title": "Tencent COS",
          "icon": "media/cos.svg"
        }
      ]
    },
    "views": {
      "tencentCosUpload": [
        {
          "type": "webview",
          "id": "tencentCosUpload.sidebar",
          "name": "COS 管理",
          "when": "true",
          "visibility": "visible"
        }
      ]
    }
  }
}
```

## 配置说明

### `viewsContainers.activitybar`

```json
{
  "id": "tencentCosUpload",
  "title": "Tencent COS",
  "icon": "media/cos.svg"
}
```

字段说明：

| 字段 | 作用 |
|---|---|
| `id` | Activity Bar 容器唯一 ID |
| `title` | 鼠标悬停时显示的名称 |
| `icon` | 侧边栏图标路径 |

推荐图标：

- 使用 SVG
- 使用单色图标
- 使用 `currentColor`
- 不要使用过于复杂的渐变
- 不要依赖远程图片

## SVG 图标示例

```1:12:examples/media/cos.svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <path
    fill="currentColor"
    d="M12 2C7.58 2 4 3.79 4 6v12c0 2.21 3.58 4 8 4s8-1.79 8-4V6c0-2.21-3.58-4-8-4Zm0 2c3.31 0 6 .9 6 2s-2.69 2-6 2-6-.9-6-2 2.69-2 6-2Zm0 16c-3.31 0-6-.9-6-2v-2.06C7.46 16.61 9.56 17 12 17s4.54-.39 6-1.06V18c0 1.1-2.69 2-6 2Z"
  />
</svg>
```

---

# 二、注册 Sidebar WebView

`package.json` 中声明 WebView 后，需要在扩展端注册 `WebviewViewProvider`。

## Provider 基础示例

```1:76:examples/src/sidebarProvider.ts
import * as vscode from 'vscode';

export class SidebarProvider
  implements vscode.WebviewViewProvider {
  public static readonly viewType = 'tencentCosUpload.sidebar';

  private view?: vscode.WebviewView;

  constructor(
    private readonly extensionUri: vscode.Uri
  ) {}

  resolveWebviewView(
    webviewView: vscode.WebviewView
  ): void {
    this.view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(
          this.extensionUri,
          'dist',
          'webview'
        )
      ]
    };

    webviewView.webview.html =
      this.getHtmlForWebview(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(
      async (message) => {
        await this.handleMessage(message);
      }
    );
  }

  private async handleMessage(
    message: unknown
  ): Promise<void> {
    if (
      typeof message !== 'object' ||
      message === null ||
      !('type' in message)
    ) {
      return;
    }

    const data = message as {
      type: string;
      payload?: unknown;
    };

    if (data.type === 'ready') {
      this.postMessage({
        type: 'initialized',
        payload: {
          message: 'WebView 已连接'
        }
      });
    }
  }

  private postMessage(message: unknown): void {
    void this.view?.webview.postMessage(message);
  }

  private getHtmlForWebview(
    webview: vscode.Webview
  ): string {
    return '<!DOCTYPE html><html><body>Loading...</body></html>';
  }
}
```

## 在 `activate` 中注册

```1:22:examples/src/extension.ts
import * as vscode from 'vscode';
import { SidebarProvider } from './sidebarProvider';

export function activate(
  context: vscode.ExtensionContext
): void {
  const provider = new SidebarProvider(
    context.extensionUri
  );

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      SidebarProvider.viewType,
      provider,
      {
        webviewOptions: {
          retainContextWhenHidden: true
        }
      }
    )
  );
}
```

## 侧边栏打开过程

用户点击 Activity Bar 图标后：

1. VS Code 显示 `tencentCosUpload` 容器。
2. VS Code 创建 `tencentCosUpload.sidebar`。
3. 调用 `resolveWebviewView`。
4. 扩展设置 WebView HTML。
5. Vue 页面加载。
6. Vue 发送 `ready` 消息。
7. 扩展返回初始化数据。

---

# 三、`WebviewView` 和 `WebviewPanel` 的区别

## `WebviewView`

适合：

- Activity Bar 侧边栏
- Primary Sidebar
- Panel 区域
- 常驻工具面板

特点：

- 由 VS Code 管理生命周期
- 用户点击侧边栏时显示
- 可以被隐藏
- 适合扩展主界面

```ts
vscode.window.registerWebviewViewProvider(
	'example.sidebar',
	provider
);
```

## `WebviewPanel`

适合：

- 独立编辑器标签页
- 图片预览
- 复杂的大型操作界面
- 多个独立页面

```ts
const panel = vscode.window.createWebviewPanel(
	'example.panel',
	'图片预览',
	vscode.ViewColumn.One,
	{
		enableScripts: true
	}
);
```

如果目标是“点击 Activity Bar 图标后打开管理界面”，优先使用 `WebviewView`。

---

# 四、WebView HTML 的安全生成方式

不要直接加载远程 CDN 的 Vue 文件：

```html
<script src="https://unpkg.com/vue"></script>
```

原因：

- 依赖网络
- 破坏严格 CSP
- 供应链风险更高
- 插件离线时无法运行
- 难以控制版本

应该在本地构建 Vue 项目，然后将构建产物放进扩展目录。

## WebView HTML 示例

```1:105:examples/src/sidebarProvider.ts
private getHtmlForWebview(
  webview: vscode.Webview
): string {
  const nonce = createNonce();

  const scriptUri = webview.asWebviewUri(
    vscode.Uri.joinPath(
      this.extensionUri,
      'dist',
      'webview',
      'assets',
      'index.js'
    )
  );

  const styleUri = webview.asWebviewUri(
    vscode.Uri.joinPath(
      this.extensionUri,
      'dist',
      'webview',
      'assets',
      'index.css'
    )
  );

  const csp = [
    "default-src 'none'",
    `style-src ${webview.cspSource}`,
    `script-src 'nonce-${nonce}'`,
    `img-src ${webview.cspSource} https: data:`,
    "font-src 'self'"
  ].join('; ');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta
    http-equiv="Content-Security-Policy"
    content="${csp}"
  >
  <meta
    name="viewport"
    content="width=device-width, initial-scale=1.0"
  >
  <link rel="stylesheet" href="${styleUri}">
  <title>Tencent COS</title>
</head>
<body>
  <div id="app"></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}

function createNonce(): string {
  const characters =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

  let result = '';

  for (let index = 0; index < 32; index++) {
    result += characters.charAt(
      Math.floor(Math.random() * characters.length)
    );
  }

  return result;
}
```

注意：

- `script-src` 使用随机 `nonce`
- 不要使用宽松的 `script-src *`
- 不要随意添加 `'unsafe-inline'`
- `default-src` 建议设置为 `'none'`
- 脚本和样式使用本地构建文件
- 资源路径必须通过 `asWebviewUri` 转换

---

# 五、Vue 项目结构

推荐将 Vue 前端和 Extension Host 分开：

```text
project/
├── src/
│   ├── extension.ts
│   ├── sidebarProvider.ts
│   └── services/
├── webview/
│   ├── index.html
│   ├── main.ts
│   ├── App.vue
│   ├── components/
│   └── composables/
├── media/
│   └── cos.svg
├── dist/
│   ├── extension.js
│   └── webview/
├── package.json
└── vite.config.ts
```

职责划分：

| 位置 | 职责 |
|---|---|
| `src/extension.ts` | 扩展生命周期和命令 |
| `src/sidebarProvider.ts` | WebView 生命周期和消息路由 |
| `src/services` | COS、配置、安全存储 |
| `webview/App.vue` | 页面布局 |
| `webview/components` | Vue UI 组件 |
| `webview/composables` | 与 VS Code 通信、状态管理 |
| `dist/webview` | Vue 构建产物 |

---

# 六、使用 Vue + Vite

## 创建 Vue 项目

如果是新建前端目录，可以使用：

```1:1:examples/terminal
pnpm create vite webview --template vue-ts
```

常见依赖：

```1:8:examples/package.json
{
  "dependencies": {
    "vue": "^3.5.0"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^6.0.0",
    "vite": "^7.0.0",
    "typescript": "^5.0.0"
  }
}
```

当前阶段不一定需要额外 UI 组件库。VS Code WebView 更适合：

- 使用 VS Code CSS 变量
- 自己实现轻量组件
- 或使用 `@vscode/webview-ui-toolkit`

如果使用 Vue 组件库，应确保它：

- 支持 CSP
- 不依赖动态 `eval`
- 不强制加载 CDN
- 不注入不受控的内联脚本
- 能正确适配 VS Code 深色主题

---

# 七、Vite 配置

Vite 的构建输出需要放到扩展可以读取的位置。

## `vite.config.ts` 示例

```1:39:examples/webview/vite.config.ts
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [vue()],
  root: resolve(__dirname),
  base: './',
  build: {
    outDir: resolve(
      __dirname,
      '../dist/webview'
    ),
    emptyOutDir: true,
    assetsDir: 'assets',
    rollupOptions: {
      output: {
        entryFileNames: 'assets/index.js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name][extname]'
      }
    }
  }
});
```

关键配置：

```ts
base: './'
```

这样构建后的资源路径是相对路径，方便扩展端重写为 `webview.asWebviewUri(...)`。

---

# 八、Vue 入口

## `main.ts`

```1:10:examples/webview/main.ts
import { createApp } from 'vue';
import App from './App.vue';
import './style.css';

createApp(App).mount('#app');
```

## `index.html`

```1:18:examples/webview/index.html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8">
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0"
    >
    <title>Tencent COS</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/main.ts"></script>
  </body>
</html>
```

Vite 开发时使用 `index.html`，生产构建后扩展端不直接使用它，而是读取构建后的 JS 和 CSS。

---

# 九、Vue 页面示例

```1:78:examples/webview/App.vue
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  onExtensionMessage,
  postToExtension
} from './vscode';

interface CosConfig {
  id: string;
  name: string;
  region: string;
  bucket: string;
  prefix: string;
}

interface ImageObject {
  key: string;
  size: number;
  lastModified?: string;
}

const configs = ref<CosConfig[]>([]);
const activeConfigId = ref<string | undefined>();
const objects = ref<ImageObject[]>([]);
const loading = ref(false);
const statusMessage = ref('');

const activeConfig = computed(() =>
  configs.value.find(
    (item) => item.id === activeConfigId.value
  )
);

function configure(): void {
  postToExtension({
    type: 'configure'
  });
}

function upload(): void {
  postToExtension({
    type: 'upload-image'
  });
}

function refresh(): void {
  loading.value = true;

  postToExtension({
    type: 'list-images'
  });
}

function selectConfig(id: string): void {
  postToExtension({
    type: 'select-config',
    payload: { id }
  });
}

onMounted(() => {
  onExtensionMessage((message) => {
    if (message.type === 'initialized') {
      configs.value = message.payload.configs;
      activeConfigId.value =
        message.payload.activeConfigId;
    }

    if (message.type === 'images') {
      objects.value = message.payload.objects;
      loading.value = false;
    }

    if (message.type === 'status') {
      statusMessage.value = message.payload.message;
      loading.value = false;
    }

    if (message.type === 'error') {
      statusMessage.value = message.payload.message;
      loading.value = false;
    }
  });

  postToExtension({
    type: 'ready'
  });
});
</script>

<template>
  <main class="app">
    <header class="header">
      <h1>Tencent COS</h1>
      <p v-if="activeConfig">
        {{ activeConfig.name }}
      </p>
      <p v-else>
        尚未配置 COS
      </p>
    </header>

    <section class="actions">
      <button @click="configure">
        管理配置
      </button>

      <button @click="upload">
        上传图片
      </button>

      <button
        :disabled="loading"
        @click="refresh"
      >
        {{ loading ? '加载中…' : '刷新图片' }}
      </button>
    </section>

    <section class="config-list">
      <h2>配置</h2>

      <button
        v-for="config in configs"
        :key="config.id"
        :class="{ active: config.id === activeConfigId }"
        @click="selectConfig(config.id)"
      >
        {{ config.name }}
      </button>
    </section>

    <section class="objects">
      <h2>图片 Object</h2>

      <p v-if="objects.length === 0">
        暂无图片
      </p>

      <ul v-else>
        <li
          v-for="object in objects"
          :key="object.key"
        >
          {{ object.key }}
        </li>
      </ul>
    </section>

    <p v-if="statusMessage" class="status">
      {{ statusMessage }}
    </p>
  </main>
</template>
```

这里的 `button` 只是示例。真实项目中可以改为：

- VS Code Webview UI Toolkit
- 自定义 Vue 组件
- 轻量 UI 组件库
- 面向 VS Code 主题的 CSS 组件

---

# 十、WebView 与扩展端通信

通信是整个架构的关键。

## WebView 端封装 `postMessage`

```1:54:examples/webview/vscode.ts
declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
};

const vscode = acquireVsCodeApi();

export interface ExtensionMessage {
  type: string;
  payload?: any;
}

type MessageHandler = (
  message: ExtensionMessage
) => void;

const handlers: MessageHandler[] = [];

window.addEventListener('message', (event) => {
  const message = event.data as ExtensionMessage;

  for (const handler of handlers) {
    handler(message);
  }
});

export function postToExtension(
  message: ExtensionMessage
): void {
  vscode.postMessage(message);
}

export function onExtensionMessage(
  handler: MessageHandler
): () => void {
  handlers.push(handler);

  return () => {
    const index = handlers.indexOf(handler);

    if (index >= 0) {
      handlers.splice(index, 1);
    }
  };
}

export function saveWebviewState(
  state: unknown
): void {
  vscode.setState(state);
}

export function getWebviewState(): unknown {
  return vscode.getState();
}
```

## 扩展端接收消息

```1:78:examples/src/sidebarProvider.ts
private registerMessageHandler(
  webviewView: vscode.WebviewView
): vscode.Disposable {
  return webviewView.webview.onDidReceiveMessage(
    async (message) => {
      switch (message.type) {
        case 'ready':
          await this.sendInitialState();
          break;

        case 'configure':
          await vscode.commands.executeCommand(
            'tencent-cos-upload.configureCos'
          );
          await this.sendInitialState();
          break;

        case 'upload-image':
          await vscode.commands.executeCommand(
            'tencent-cos-upload.uploadImage'
          );
          await this.sendStatus('上传流程已完成');
          break;

        case 'list-images':
          await this.loadImages();
          break;

        case 'select-config':
          await this.selectConfig(
            message.payload?.id
          );
          break;

        default:
          break;
      }
    }
  );
}
```

## 扩展端主动发送消息

```1:28:examples/src/sidebarProvider.ts
private async sendStatus(
  message: string
): Promise<void> {
  await this.view?.webview.postMessage({
    type: 'status',
    payload: {
      message
    }
  });
}

private async sendError(
  message: string
): Promise<void> {
  await this.view?.webview.postMessage({
    type: 'error',
    payload: {
      message
    }
  });
}
```

## 推荐消息结构

```ts
interface MessageToExtension {
  type:
    | 'ready'
    | 'configure'
    | 'upload-image'
    | 'list-images'
    | 'select-config';

  requestId?: string;
  payload?: unknown;
}

interface MessageToWebview {
  type:
    | 'initialized'
    | 'images'
    | 'status'
    | 'error'
    | 'progress';

  requestId?: string;
  payload?: unknown;
}
```

## 推荐使用 `requestId`

如果存在并发请求，可以给每个消息增加请求 ID：

```1:18:examples/webview/message.ts
const requestId =
  crypto.randomUUID();

postToExtension({
  type: 'list-images',
  requestId,
  payload: {
    prefix: 'images/'
  }
});
```

扩展端返回：

```1:12:examples/src/sidebarProvider.ts
await webview.postMessage({
  type: 'images',
  requestId: message.requestId,
  payload: {
    objects
  }
});
```

这样可以防止旧请求的响应覆盖新请求。

---

# 十一、不要让 WebView 直接操作 COS

错误架构：

```text
Vue WebView
    ↓
SecretId / SecretKey
    ↓
COS SDK
```

这会导致：

- 密钥暴露给页面脚本
- 页面存在 XSS 时密钥可能被窃取
- WebView 调试时可能看到敏感数据
- 前端打包文件中可能意外包含密钥
- 无法有效控制每个操作的权限

正确架构：

```text
Vue WebView
    ↓ 发送 operation 消息
Extension Host
    ↓ 读取 SecretStorage
COS SDK
    ↓
Extension Host
    ↓ 返回脱敏结果
Vue WebView
```

WebView 只能发送意图：

```ts
{
  "type": "upload-image"
}
```

不要发送密钥：

```ts
{
  "type": "upload-image",
  "secretKey": "..."
}
```

---

# 十二、扩展端执行命令还是直接调用服务

有两种常见方式。

## 方式一：WebView 调用已有命令

```ts
await vscode.commands.executeCommand(
  'tencent-cos-upload.uploadImage'
);
```

优点：

- 可以复用已有命令
- 改造成本较低
- 命令面板和 WebView 行为一致

缺点：

- 命令通常会弹出 VS Code 原生对话框
- WebView 难以实时获取详细状态
- 命令返回值设计不一定适合 UI

## 方式二：WebView 消息直接调用服务层

```ts
case 'upload-image':
  await this.cosService.uploadImage();
  await this.view?.webview.postMessage({
    type: 'upload-finished',
    payload: {
      objectKey
    }
  });
  break;
```

优点：

- WebView 可以获得明确的结果
- 进度、错误和状态更容易同步
- 用户体验更好

缺点：

- 需要重新设计服务层接口
- 命令和 WebView 需要共享业务逻辑

推荐结构：

```text
命令 ───────┐
            ├── CosService
WebView ────┘
```

不要让命令成为业务逻辑的唯一入口。

---

# 十三、在 WebView 中实现文件选择

WebView 本身不能直接使用 VS Code 的系统文件选择器。

错误示例：

```ts
const input = document.createElement('input');
input.type = 'file';
input.click();
```

这种方式可能可以读取浏览器沙箱中的文件，但不能自然地获得 VS Code 文件 URI，也不能直接使用扩展宿主中的文件权限。

推荐方式：

```text
点击 Vue 按钮
    ↓
postMessage('choose-image')
    ↓
扩展端调用 showOpenDialog
    ↓
扩展端读取本地文件
    ↓
返回文件元数据或执行上传
```

WebView：

```1:12:examples/webview/App.vue
function chooseImage(): void {
  postToExtension({
    type: 'choose-image'
  });
}
```

扩展端：

```1:34:examples/src/sidebarProvider.ts
case 'choose-image': {
  const result = await vscode.window.showOpenDialog({
    canSelectFiles: true,
    canSelectFolders: false,
    canSelectMany: false,
    filters: {
      Images: ['png', 'jpg', 'jpeg', 'gif', 'webp']
    }
  });

  if (!result?.[0]) {
    return;
  }

  await this.view?.webview.postMessage({
    type: 'selected-image',
    payload: {
      name: result[0].path
    }
  });

  break;
}
```

更安全的方式是扩展端选择文件后直接执行上传，WebView 只接收结果。

---

# 十四、文件路径和资源 URI

WebView 不能直接使用本地绝对路径：

```html
<img src="C:\Users\demo\image.png">
```

应该使用：

```ts
const imageUri = webview.asWebviewUri(
  vscode.Uri.file('/tmp/image.png')
);
```

然后传给 WebView：

```ts
await webview.postMessage({
  type: 'preview-image',
  payload: {
    uri: imageUri.toString()
  }
});
```

Vue：

```1:16:examples/webview/App.vue
const previewUri = ref('');

onMounted(() => {
  onExtensionMessage((message) => {
    if (message.type === 'preview-image') {
      previewUri.value =
        message.payload.uri;
    }
  });
});
```

```1:7:examples/webview/App.vue
<template>
  <img
    v-if="previewUri"
    :src="previewUri"
    alt="图片预览"
  >
</template>
```

同时需要在 `localResourceRoots` 中允许对应目录：

```ts
webviewView.webview.options = {
  enableScripts: true,
  localResourceRoots: [
    vscode.Uri.joinPath(
      this.extensionUri,
      'media'
    )
  ]
};
```

不要把扩展宿主中的任意目录都加入 `localResourceRoots`。

---

# 十五、WebView 安全配置

## 1. 使用 CSP

最基本的 CSP：

```html
<meta
  http-equiv="Content-Security-Policy"
  content="
    default-src 'none';
    style-src ${webview.cspSource};
    script-src 'nonce-${nonce}';
    img-src ${webview.cspSource} https: data:;
    font-src ${webview.cspSource};
  "
>
```

推荐策略：

```text
default-src 'none'
```

表示默认禁止所有资源。

然后按需开放：

```text
script-src
style-src
img-src
font-src
```

不要直接使用：

```text
script-src *
```

也不要默认使用：

```text
'unsafe-eval'
'unsafe-inline'
```

## 2. 使用 nonce

每次生成 WebView HTML 时都生成新的 nonce：

```ts
const nonce = createNonce();
```

HTML：

```html
<script nonce="${nonce}" src="${scriptUri}"></script>
```

CSP：

```text
script-src 'nonce-随机值'
```

这样可以限制只有带正确 nonce 的脚本才能执行。

## 3. 防止 XSS

不要把用户输入直接拼进 HTML：

```ts
return `<h1>${userInput}</h1>`;
```

因为 `userInput` 可能包含：

```html
<img src=x onerror=alert(1)>
```

Vue 模板默认会转义文本：

```vue
<span>{{ userInput }}</span>
```

谨慎使用：

```vue
<div v-html="userInput"></div>
```

只有在内容经过严格清理后才能使用 `v-html`。

## 4. 资源白名单

```ts
localResourceRoots: [
  vscode.Uri.joinPath(
    extensionUri,
    'dist',
    'webview'
  )
]
```

不要使用：

```ts
localResourceRoots: [
  vscode.Uri.file('/')
]
```

这会扩大 WebView 可访问的本地资源范围。

## 5. WebView 消息校验

不要默认相信 WebView 发来的消息。

```1:41:examples/src/sidebarProvider.ts
private isValidMessage(
  message: unknown
): message is {
  type: string;
  payload?: unknown;
} {
  if (
    typeof message !== 'object' ||
    message === null
  ) {
    return false;
  }

  if (!('type' in message)) {
    return false;
  }

  return typeof message.type === 'string';
}
```

扩展端：

```1:25:examples/src/sidebarProvider.ts
webview.onDidReceiveMessage(
  async (message) => {
    if (!this.isValidMessage(message)) {
      return;
    }

    const allowedTypes = new Set([
      'ready',
      'configure',
      'upload-image',
      'list-images',
      'select-config'
    ]);

    if (!allowedTypes.has(message.type)) {
      return;
    }

    await this.handleMessage(message);
  }
);
```

对于带参数的消息，还要校验：

- 类型
- 字符串长度
- ID 是否属于当前配置
- 前缀格式
- 文件名格式
- 数组最大长度

---

# 十六、权限配置

VS Code 扩展没有浏览器那种完整的 `permissions` 字段。

也就是说，不能简单写：

```json
{
  "permissions": [
    "filesystem",
    "network",
    "secrets"
  ]
}
```

VS Code 扩展的能力主要来自：

- 扩展 API
- Node.js 运行时
- 用户授予的操作系统权限
- Workspace Trust
- 扩展自身的实现

## 1. `enableScripts`

```ts
webview.options = {
  enableScripts: true
};
```

含义是允许 WebView 执行 JavaScript。

如果页面只是静态 HTML，可以设置为：

```ts
enableScripts: false
```

但 Vue 应用必须设置为 `true`。

## 2. `localResourceRoots`

```ts
localResourceRoots: [
  vscode.Uri.joinPath(
    extensionUri,
    'dist',
    'webview'
  )
]
```

限制 WebView 能读取的本地资源目录。

## 3. `enableCommandUris`

默认不要开启：

```ts
enableCommandUris: false
```

如果开启，WebView 中的链接可能直接执行 VS Code 命令，风险较高。

## 4. Workspace Trust

涉及以下能力时需要考虑工作区信任：

- 执行本地命令
- 运行项目脚本
- 读取工作区文件
- 访问工作区中的敏感内容
- 自动执行任务

可以在 `package.json` 中声明受限能力：

```json
{
  "capabilities": {
    "untrustedWorkspaces": {
      "supported": true,
      "description": "该扩展不需要执行工作区代码。"
    }
  }
}
```

如果扩展不支持不受信任工作区，可以声明：

```json
{
  "capabilities": {
    "untrustedWorkspaces": {
      "supported": false,
      "description": "该扩展需要受信任的工作区。"
    }
  }
}
```

对于单纯的云存储配置和图片上传，通常可以设计为支持不受信任工作区，但必须：

- 不执行项目脚本
- 不读取整个工作区
- 不运行终端命令
- 只读取用户通过文件选择器明确选择的文件

## 5. `extensionKind`

扩展可以运行在本地或远程扩展主机。

```json
{
  "extensionKind": [
    "workspace",
    "ui"
  ]
}
```

常见含义：

```json
{
  "extensionKind": [
    "workspace"
  ]
}
```

适合需要访问工作区文件和 Node.js 服务的扩展。

```json
{
  "extensionKind": [
    "ui"
  ]
}
```

适合只需要 UI、不需要工作区资源的扩展。

如果扩展需要访问本地文件和云 SDK，通常要认真考虑远程开发场景：

- 文件究竟位于本地还是远程
- COS 请求从本地发出还是远程发出
- 密钥保存在哪一端
- WebView 资源在哪一端构建

---

# 十七、密钥安全

## 错误方式：发送到 Vue

```ts
webview.postMessage({
  type: 'credentials',
  payload: {
    secretId,
    secretKey
  }
});
```

## 正确方式：只发送脱敏状态

```ts
webview.postMessage({
  type: 'config-status',
  payload: {
    configured: true,
    name: '图片仓库',
    region: 'ap-guangzhou',
    bucket: 'example-1250000000'
  }
});
```

## 密钥存储

```ts
await context.secrets.store(
  'cos.credentials.config-id',
  JSON.stringify({
    secretId,
    secretKey
  })
);
```

读取：

```ts
const value = await context.secrets.get(
  'cos.credentials.config-id'
);
```

WebView 只负责触发：

```ts
postToExtension({
  type: 'test-config'
});
```

扩展端读取 `SecretStorage` 后执行测试。

---

# 十八、COS URL 和图片预览的安全问题

如果 Bucket 是私有的，下面这种公共地址不一定能访问：

```text
https://bucket.cos.region.myqcloud.com/image.png
```

更安全的方式是：

```text
扩展端读取对象
    ↓
生成短时效签名 URL
    ↓
只将短时效 URL 发送给 WebView
```

不要把长期有效的访问凭证传到前端。

## 短时效 URL 处理原则

- 过期时间尽可能短
- 不保存到 `globalState`
- 不写入日志
- 不放进普通配置
- 不通过 URL 参数传 SecretKey
- WebView 关闭后及时丢弃
- 仅为当前对象生成

如果不需要内嵌预览，可以使用：

```ts
await vscode.env.openExternal(
  vscode.Uri.parse(signedUrl)
);
```

让系统浏览器打开，而不是把 URL 长时间留在 WebView 状态中。

---

# 十九、WebView 状态保存

WebView 被隐藏后可能会被销毁。可以使用 `getState` 和 `setState` 保存非敏感界面状态。

```1:30:examples/webview/state.ts
declare function acquireVsCodeApi(): {
  getState(): unknown;
  setState(state: unknown): void;
};

const vscode = acquireVsCodeApi();

export interface ViewState {
  selectedTab: string;
  prefix: string;
}

export function saveState(
  state: ViewState
): void {
  vscode.setState(state);
}

export function loadState(): ViewState {
  return (
    vscode.getState() as ViewState | undefined
  ) ?? {
    selectedTab: 'images',
    prefix: ''
  };
}
```

可以保存：

- 当前 Tab
- 当前筛选条件
- 当前前缀
- 当前排序方式
- 是否展开某个区域

不要保存：

- SecretKey
- SecretId
- Token
- 完整签名 URL
- COS 原始响应中的敏感字段

---

# 二十、Vue 中适配 VS Code 主题

WebView 应使用 VS Code 提供的 CSS 变量。

## CSS 示例

```1:77:examples/webview/style.css
:root {
  color-scheme: light dark;
}

body {
  margin: 0;
  padding: 12px;
  color: var(--vscode-foreground);
  background: var(--vscode-sideBar-background);
  font-family: var(--vscode-font-family);
  font-size: var(--vscode-font-size);
}

button {
  color: var(--vscode-button-foreground);
  background: var(--vscode-button-background);
  border: 0;
  border-radius: 2px;
  padding: 6px 10px;
  cursor: pointer;
}

button:hover {
  background: var(--vscode-button-hoverBackground);
}

button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

input {
  color: var(--vscode-input-foreground);
  background: var(--vscode-input-background);
  border: 1px solid var(--vscode-input-border);
  padding: 6px 8px;
}

.card {
  color: var(--vscode-editor-foreground);
  background: var(--vscode-editor-background);
  border: 1px solid var(--vscode-panel-border);
  padding: 10px;
}

.status {
  color: var(--vscode-descriptionForeground);
}
```

常用变量：

| 变量 | 用途 |
|---|---|
| `--vscode-foreground` | 普通前景色 |
| `--vscode-descriptionForeground` | 描述文本颜色 |
| `--vscode-editor-background` | 编辑器背景色 |
| `--vscode-sideBar-background` | 侧边栏背景色 |
| `--vscode-button-background` | 按钮背景色 |
| `--vscode-button-foreground` | 按钮文字色 |
| `--vscode-button-hoverBackground` | 按钮悬停颜色 |
| `--vscode-input-background` | 输入框背景色 |
| `--vscode-input-foreground` | 输入框文字色 |
| `--vscode-focusBorder` | 焦点边框 |
| `--vscode-panel-border` | 面板边框 |

不要固定使用纯黑、纯白作为主要主题颜色。

---

# 二十一、推荐的消息流程

## 页面初始化

```text
WebView 加载
    ↓
Vue postMessage({ type: 'ready' })
    ↓
Extension Host 读取配置
    ↓
Extension Host postMessage({ type: 'initialized' })
    ↓
Vue 更新界面
```

## 上传图片

```text
Vue 点击“上传”
    ↓
postMessage({ type: 'upload-image' })
    ↓
Extension Host 打开文件选择器
    ↓
校验图片
    ↓
读取 SecretStorage
    ↓
调用 COS SDK
    ↓
发送 progress
    ↓
发送 upload-success / error
```

## 获取图片列表

```text
Vue 点击“刷新”
    ↓
postMessage({ type: 'list-images' })
    ↓
Extension Host 获取当前配置
    ↓
调用 COS getBucket
    ↓
过滤图片 Object
    ↓
postMessage({ type: 'images', payload })
    ↓
Vue 渲染列表
```

---

# 二十二、建议的消息白名单

```1:26:examples/src/messageTypes.ts
export const allowedMessages = new Set([
  'ready',
  'configure',
  'select-config',
  'delete-config',
  'test-config',
  'choose-image',
  'upload-image',
  'list-images',
  'copy-object-url',
  'open-object-url'
]);

export type MessageType =
  | 'ready'
  | 'configure'
  | 'select-config'
  | 'delete-config'
  | 'test-config'
  | 'choose-image'
  | 'upload-image'
  | 'list-images'
  | 'copy-object-url'
  | 'open-object-url';
```

所有消息进入扩展端后都应先判断：

```ts
if (!allowedMessages.has(message.type)) {
  return;
}
```

不要让 WebView 任意调用命令：

```ts
await vscode.commands.executeCommand(
  message.command
);
```

因为这样可能将任意命令执行能力暴露给页面。

---

# 二十三、建议的 `package.json` 贡献点

完整示例：

```1:96:examples/package.json
{
  "activationEvents": [
    "onView:tencentCosUpload.sidebar"
  ],
  "contributes": {
    "viewsContainers": {
      "activitybar": [
        {
          "id": "tencentCosUpload",
          "title": "Tencent COS",
          "icon": "media/cos.svg"
        }
      ]
    },
    "views": {
      "tencentCosUpload": [
        {
          "type": "webview",
          "id": "tencentCosUpload.sidebar",
          "name": "COS 管理",
          "visibility": "visible"
        }
      ]
    },
    "commands": [
      {
        "command": "tencentCosUpload.open",
        "title": "Tencent COS: 打开管理面板"
      }
    ],
    "menus": {
      "view/title": [
        {
          "command": "tencentCosUpload.refresh",
          "when": "view == tencentCosUpload.sidebar",
          "group": "navigation"
        }
      ]
    }
  },
  "capabilities": {
    "untrustedWorkspaces": {
      "supported": true,
      "description": "扩展只读取用户明确选择的图片，不执行工作区代码。"
    }
  }
}
```

---

# 二十四、是否需要 UI 组件库

不一定需要。

## 方案一：原生 Vue + VS Code CSS 变量

适合：

- 配置表单
- 按钮
- 列表
- 空状态
- 加载状态
- 简单卡片

优点：

- 依赖少
- CSP 兼容性好
- 主题适配简单
- 体积小

## 方案二：`@vscode/webview-ui-toolkit`

适合：

- 想使用更接近 VS Code 的控件
- 需要 Button、Input、Dropdown 等组件
- 希望快速统一视觉风格

需要注意：

- 检查当前维护状态和兼容版本
- 验证 Vue 集成方式
- 检查生产构建后的 CSP
- 不要从 CDN 加载组件

## 方案三：通用 Vue UI 框架

例如某些 Vue 组件库，但要检查：

- 是否依赖 `eval`
- 是否需要动态注入脚本
- 是否使用内联 style
- 是否依赖 CDN
- 是否支持暗色主题
- 构建后资源是否能通过 WebView URI 加载

对于侧边栏这类窄界面，建议先使用原生 Vue + VS Code CSS 变量，不要过早引入体积较大的 UI 框架。

---

# 二十五、推荐的最终结构

```text
src/
├── extension.ts
├── sidebarProvider.ts
├── messageRouter.ts
├── services/
│   ├── cosService.ts
│   ├── configService.ts
│   └── secretService.ts
└── types/
    └── messages.ts

webview/
├── index.html
├── main.ts
├── App.vue
├── style.css
├── vscode.ts
├── components/
│   ├── ConfigPanel.vue
│   ├── UploadPanel.vue
│   ├── ObjectList.vue
│   └── EmptyState.vue
└── composables/
    └── useExtensionMessage.ts

media/
└── cos.svg

dist/
├── extension.js
└── webview/
    └── assets/
```

建议数据流：

```text
Vue Component
    ↓
Vue composable
    ↓
postMessage
    ↓
WebviewViewProvider
    ↓
messageRouter
    ↓
configService / cosService
    ↓
postMessage
    ↓
Vue state
```

---

# 结论

实现侧边栏 WebView 的核心步骤是：

1. 使用 `viewsContainers.activitybar` 添加 Activity Bar 图标。
2. 使用 `views` 声明 `webview` 类型的侧边栏视图。
3. 使用 `WebviewViewProvider` 注册 WebView。
4. 使用 `asWebviewUri` 加载本地 Vue 构建产物。
5. 使用 CSP 和 nonce 限制脚本执行。
6. 使用 `postMessage` 实现 Vue 与扩展宿主通信。
7. 让扩展宿主负责 COS、文件系统和密钥操作。
8. 使用 Vue + Vite 构建前端。
9. 使用 VS Code CSS 变量适配主题。
10. 使用 `SecretStorage` 保存敏感信息。
11. 使用消息白名单和参数校验保护通信入口。
12. 不把 COS 密钥、签名 URL 和原始敏感响应发送到 WebView。

对于当前扩展，推荐先实现：

```text
Activity Bar 图标
    ↓
Sidebar WebView
    ↓
Vue 配置页面
    ↓
Vue 上传页面
    ↓
Vue 图片 Object 列表
```

暂时不需要 Webview Panel、复杂路由、状态管理库或大型 UI 组件库。