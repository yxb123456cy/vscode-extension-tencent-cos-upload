import * as vscode from 'vscode';
export class SidebarProvider implements vscode.WebviewViewProvider {
    public static readonly viewType = 'tencentCosUpload.sidebar';

    private view?: vscode.WebviewView;
    constructor(
        private readonly extensionUri: vscode.Uri
    ) { }
    resolveWebviewView(webviewView: vscode.WebviewView, context: vscode.WebviewViewResolveContext, token: vscode.CancellationToken): Thenable<void> | void {
        this.view = webviewView;
        // 1. 配置 WebView 选项
        webviewView.webview.options = {
            enableScripts: true, // 允许执行 JavaScript
            localResourceRoots: [
                vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview') // 限制访问构建产物目录
            ]
        };
        // 2. 加载渲染 HTML
        webviewView.webview.html = this.getHtmlForWebview(webviewView.webview);

        // 3. 监听来自前端的消息
        webviewView.webview.onDidReceiveMessage(async (message) => {
            await this.handleMessage(message);
        });
    }
    private async handleMessage(message: unknown): Promise<void> {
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

        // 示例：处理前端发来的 ready 握手信号
        if (data.type === 'ready') {
            this.postMessage({
                type: 'initialized',
                payload: {
                    message: 'WebView 已连接'
                }
            });
        }
    }

    public postMessage(message: unknown): void {
        void this.view?.webview.postMessage(message);
    }
    /**
   * 完善此方法：动态拼装 Vue/React 打包后的静态资源路径
   */
    private getHtmlForWebview(webview: vscode.Webview): string {
        // 指向 Vite 打包后的 JS 和 CSS 文件（根据你 Vite 实际输出的目录调整，通常在 assets 目录下）
        const scriptUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'assets', 'index.js')
        );
        const styleUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'assets', 'index.css')
        );
        // 生成一个随机 nonce（随机数）用于 CSP 安全校验，允许加载内联样式/脚本（如果 Vite 需要）
        const nonce = getNonce();

        return `<!DOCTYPE html>
    <html lang="zh-CN">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <meta http-equiv="Content-Security-Policy" content="
            default-src 'none';
            script-src ${webview.cspSource} 'nonce-${nonce}';
            style-src ${webview.cspSource} 'unsafe-inline';
            img-src ${webview.cspSource} https: data: blob:;
            font-src ${webview.cspSource} data:;
            connect-src ${webview.cspSource} https:;
        ">
        <link rel="stylesheet" href="${styleUri}">
        <title>Tencent COS Upload</title>
    </head>
    <body>
        <div id="app"></div>
        <!-- 注入编译后的前端入口 JS -->
        <script type="module" nonce="${nonce}" src="${scriptUri}"></script>
    </body>
    </html>`;
    }
}

/**
 * 辅助函数：生成随机 nonce 字符串
 */
function getNonce(): string {
    let text = '';
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < 32; i++) {
        text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;

}