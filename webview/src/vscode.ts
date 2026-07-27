export interface CosConfig {
    id: string;
    name: string;
    region: string;
    bucket: string;
    prefix: string;
}

export interface ImageObject {
    key: string;
    size: number;
    lastModified?: string;
    etag?: string;
}

export interface ExtensionMessage {
    type: string;
    payload?: {
        configs?: CosConfig[];
        activeConfigId?: string;
        message?: string;
        objects?: ImageObject[];
        objectKey?: string;
        url?: string;
        result?: { objectKey: string; url: string };
    };
}

type VsCodeApi = {
    postMessage(message: unknown): void;
    getState(): unknown;
    setState(state: unknown): void;
};

declare function acquireVsCodeApi(): VsCodeApi;

const vscode = acquireVsCodeApi();

export function postMessage(type: string, payload?: unknown): void {
    vscode.postMessage({ type, payload });
}

export function onMessage(
    handler: (message: ExtensionMessage) => void
): () => void {
    const listener = (event: MessageEvent<ExtensionMessage>) => handler(event.data);
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
}

export function getState<T>(): T | undefined {
    return vscode.getState() as T | undefined;
}

export function setState<T>(state: T): void {
    vscode.setState(state);
}

/** 根据当前配置与 Object Key 拼接图片访问链接。 */
export function buildObjectUrl(config: CosConfig | undefined, key: string): string {
    if (!config) { return ''; }
    const encoded = key.split('/').map(encodeURIComponent).join('/');
    return `https://${config.bucket}.cos.${config.region}.myqcloud.com/${encoded}`;
}

/** 从 Object Key 中提取文件名。 */
export function fileName(key: string): string {
    const parts = key.split('/');
    return parts[parts.length - 1] || key;
}

/** 从 Object Key 中提取扩展名（大写，不含点）。 */
export function fileExt(key: string): string {
    const name = fileName(key);
    const dot = name.lastIndexOf('.');
    return dot >= 0 ? name.slice(dot + 1).toUpperCase() : '';
}

/** 人性化的文件大小。 */
export function formatSize(bytes: number): string {
    if (!bytes) { return '0 B'; }
    const units = ['B', 'KB', 'MB', 'GB'];
    const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const value = bytes / Math.pow(1024, exponent);
    return `${value >= 10 || exponent === 0 ? Math.round(value) : value.toFixed(1)} ${units[exponent]}`;
}

/** 人性化的时间显示。 */
export function formatTime(value?: string): string {
    if (!value) { return ''; }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) { return ''; }
    const pad = (input: number) => String(input).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
