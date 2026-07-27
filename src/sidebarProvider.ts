import * as vscode from 'vscode';
import { ACTIVE_CONFIG_KEY, CONFIGS_KEY } from './constants';
import { CosConfig } from './types';
import { CosConfigInput, CosService } from './services/cosService';

interface WebviewMessage {
    type: string;
    payload?: Record<string, unknown>;
}

export class SidebarProvider implements vscode.WebviewViewProvider {
    public static readonly viewType = 'tencentCosUpload.sidebar';
    private view?: vscode.WebviewView;

    constructor(
        private readonly extensionUri: vscode.Uri,
        private readonly extensionContext: vscode.ExtensionContext,
        private readonly service: CosService
    ) { }

    resolveWebviewView(webviewView: vscode.WebviewView): void {
        this.view = webviewView;
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview')]
        };
        webviewView.webview.html = this.getHtmlForWebview(webviewView.webview);
        webviewView.webview.onDidReceiveMessage((message: unknown) => this.handleMessage(message));
    }

    private async handleMessage(message: unknown): Promise<void> {
        if (!this.isWebviewMessage(message)) {return;}
        try {
            switch (message.type) {
                case 'ready':
                case 'refresh':
                    await this.sendState();
                    break;
                case 'save-config':
                    await this.saveConfig(message.payload ?? {});
                    break;
                case 'select-config':
                    await this.selectConfig(message.payload ?? {});
                    break;
                case 'delete-config':
                    await this.deleteConfig(message.payload ?? {});
                    break;
                case 'test-config':
                    await this.testConfig();
                    break;
                case 'list-images':
                    await this.listImages();
                    break;
                case 'upload-image':
                    await this.uploadImage();
                    break;
                case 'open-external':
                    await this.openExternal(message.payload ?? {});
                    break;
                default:
                    break;
            }
        } catch (error) {
            await this.send({ type: 'error', payload: { message: CosService.errorMessage(error) } });
        }
    }

    private async saveConfig(payload: Record<string, unknown>): Promise<void> {
        const input = this.readConfigInput(payload);
        if (!input) {throw new Error('COS 配置参数不完整');}
        const config = await this.service.saveConfig(input);
        await this.sendState('配置已保存');
        void vscode.window.showInformationMessage(`COS 配置“${config.name}”已保存。`);
    }

    private async selectConfig(payload: Record<string, unknown>): Promise<void> {
        const id = typeof payload.id === 'string' ? payload.id : undefined;
        if (!id) {throw new Error('缺少配置 ID');}
        const config = await this.service.selectConfig(id);
        await this.sendState('配置已切换');
        void vscode.window.showInformationMessage(`已切换到 COS 配置“${config.name}”。`);
    }

    private async deleteConfig(payload: Record<string, unknown>): Promise<void> {
        const id = typeof payload.id === 'string' ? payload.id : undefined;
        if (!id) {throw new Error('缺少配置 ID');}
        await this.service.deleteConfig(id);
        await this.sendState('配置已删除');
        void vscode.window.showInformationMessage('COS 配置已删除。');
    }

    private async testConfig(): Promise<void> {
        await vscode.window.withProgress(
            { location: vscode.ProgressLocation.Notification, title: '正在测试 COS 配置' },
            () => this.service.testActiveConfig()
        );
        await this.send({ type: 'operation-success', payload: { operation: 'test-config', message: 'COS 配置测试成功' } });
        void vscode.window.showInformationMessage('COS 配置测试成功。');
    }

    private async listImages(): Promise<void> {
        const objects = await vscode.window.withProgress(
            { location: vscode.ProgressLocation.Notification, title: '正在获取 COS 图片 Object' },
            () => this.service.listImages()
        );
        await this.send({ type: 'images', payload: { objects } });
    }

    private async uploadImage(): Promise<void> {
        const selected = await vscode.window.showOpenDialog({
            canSelectFiles: true,
            canSelectFolders: false,
            canSelectMany: false,
            openLabel: '上传图片',
            filters: { 图片: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico'] }
        });
        if (!selected?.[0]) {return;}
        const result = await vscode.window.withProgress(
            { location: vscode.ProgressLocation.Notification, title: '正在上传图片', cancellable: false },
            (progress) => this.service.uploadImage(selected[0].fsPath, (message) => progress.report({ message }))
        );
        await this.send({ type: 'upload-success', payload: result });
        void vscode.window.showInformationMessage(`图片上传成功：${result.objectKey}`);
    }

    private async openExternal(payload: Record<string, unknown>): Promise<void> {
        const url = typeof payload.url === 'string' ? payload.url : undefined;
        if (!url || !/^https?:\/\//i.test(url)) {throw new Error('无效的图片链接');}
        await vscode.env.openExternal(vscode.Uri.parse(url));
    }

    private readConfigInput(payload: Record<string, unknown>): CosConfigInput | undefined {
        const fields = ['name', 'secretId', 'secretKey', 'region', 'bucket', 'prefix'];
        if (!fields.every((field) => typeof payload[field] === 'string')) {return undefined;}
        return {
            name: payload.name as string,
            secretId: payload.secretId as string,
            secretKey: payload.secretKey as string,
            region: payload.region as string,
            bucket: payload.bucket as string,
            prefix: payload.prefix as string
        };
    }

    private isWebviewMessage(message: unknown): message is WebviewMessage {
        return typeof message === 'object' && message !== null && 'type' in message
            && typeof message.type === 'string'
            && (!('payload' in message) || (typeof message.payload === 'object' && message.payload !== null));
    }

    private async sendState(message?: string): Promise<void> {
        const configs = this.extensionContext.globalState.get<CosConfig[]>(CONFIGS_KEY, []);
        const activeId = this.extensionContext.globalState.get<string>(ACTIVE_CONFIG_KEY);
        await this.send({
            type: 'initialized',
            payload: {
                configs,
                activeConfigId: configs.some((config) => config.id === activeId) ? activeId : configs[0]?.id,
                message
            }
        });
    }

    private async send(message: { type: string; payload?: unknown }): Promise<void> {
        await this.view?.webview.postMessage(message);
    }

    public postMessage(message: unknown): void {
        void this.view?.webview.postMessage(message);
    }

    private getHtmlForWebview(webview: vscode.Webview): string {
        const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'assets', 'index.js'));
        const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'assets', 'index.css'));
        const nonce = getNonce();
        return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${webview.cspSource} 'nonce-${nonce}'; style-src ${webview.cspSource} 'unsafe-inline'; img-src ${webview.cspSource} https: data: blob:; font-src ${webview.cspSource} data:; connect-src ${webview.cspSource} https:;"><link rel="stylesheet" href="${styleUri}"><title>Tencent COS Upload</title></head><body><div id="app"></div><script type="module" nonce="${nonce}" src="${scriptUri}"></script></body></html>`;
    }
}

function getNonce(): string {
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let text = '';
    for (let i = 0; i < 32; i++) {text += possible.charAt(Math.floor(Math.random() * possible.length));}
    return text;
}
