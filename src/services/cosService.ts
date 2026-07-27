import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { ACTIVE_CONFIG_KEY, CONFIGS_KEY, MAX_IMAGE_SIZE, SECRET_KEY_PREFIX } from '../constants';
import { CosConfig, CosCredentials, GetBucketData, ImageObject } from '../types';
import { createConfigId, createCosClient, getCosErrorMessage, getObjectUrl, isImageFile, normalizePrefix } from '../utils';

export interface CosConfigInput {
    name: string;
    secretId: string;
    secretKey: string;
    region: string;
    bucket: string;
    prefix: string;
}

export class CosService {
    constructor(private readonly context: vscode.ExtensionContext) { }

    getConfigs(): CosConfig[] {
        return this.context.globalState.get<CosConfig[]>(CONFIGS_KEY, []);
    }

    getActiveConfig(): CosConfig | undefined {
        const configs = this.getConfigs();
        const activeId = this.context.globalState.get<string>(ACTIVE_CONFIG_KEY);
        return configs.find((config) => config.id === activeId) ?? configs[0];
    }

    async getCredentials(configId: string): Promise<CosCredentials | undefined> {
        const value = await this.context.secrets.get(`${SECRET_KEY_PREFIX}${configId}`);
        if (!value) {return undefined;}
        try { return JSON.parse(value) as CosCredentials; } catch { return undefined; }
    }

    async saveConfig(input: CosConfigInput): Promise<CosConfig> {
        const config: CosConfig = {
            id: createConfigId(), name: input.name.trim(), region: input.region.trim(),
            bucket: input.bucket.trim(), prefix: normalizePrefix(input.prefix)
        };
        await this.context.globalState.update(CONFIGS_KEY, [...this.getConfigs(), config]);
        await this.context.globalState.update(ACTIVE_CONFIG_KEY, config.id);
        await this.context.secrets.store(`${SECRET_KEY_PREFIX}${config.id}`, JSON.stringify({
            secretId: input.secretId.trim(), secretKey: input.secretKey.trim()
        } satisfies CosCredentials));
        return config;
    }

    async selectConfig(id: string): Promise<CosConfig> {
        const config = this.getConfigs().find((item) => item.id === id);
        if (!config) {throw new Error('COS 配置不存在');}
        await this.context.globalState.update(ACTIVE_CONFIG_KEY, id);
        return config;
    }

    async deleteConfig(id: string): Promise<void> {
        const configs = this.getConfigs();
        if (!configs.some((config) => config.id === id)) {throw new Error('COS 配置不存在');}
        const next = configs.filter((config) => config.id !== id);
        await this.context.globalState.update(CONFIGS_KEY, next);
        await this.context.secrets.delete(`${SECRET_KEY_PREFIX}${id}`);
        const active = this.getActiveConfig();
        await this.context.globalState.update(ACTIVE_CONFIG_KEY, active?.id ?? next[0]?.id);
    }

    private async required(): Promise<{ config: CosConfig; credentials: CosCredentials }> {
        const config = this.getActiveConfig();
        if (!config) {throw new Error('请先配置腾讯云 COS');}
        const credentials = await this.getCredentials(config.id);
        if (!credentials) {throw new Error('当前 COS 配置缺少密钥');}
        return { config, credentials };
    }

    async testActiveConfig(): Promise<void> {
        const { config, credentials } = await this.required();
        const client = createCosClient(credentials);
        await new Promise<void>((resolve, reject) => client.getBucket({ Bucket: config.bucket, Region: config.region, Prefix: config.prefix }, (error) => error ? reject(error) : resolve()));
    }

    async listImages(): Promise<ImageObject[]> {
        const { config, credentials } = await this.required();
        const client = createCosClient(credentials);
        const objects: ImageObject[] = [];
        let marker: string | undefined;
        do {
            const data = await new Promise<GetBucketData>((resolve, reject) => client.getBucket({ Bucket: config.bucket, Region: config.region, Prefix: config.prefix, Marker: marker }, (error, result) => error ? reject(error) : resolve(result as any)));
            for (const item of data.Contents ?? []) {
                const key = item.Key ?? '';
                if (key && isImageFile(key)) {objects.push({ key, size: item.Size ?? 0, lastModified: item.LastModified, etag: item.ETag });}
            }
            marker = data.IsTruncated ? data.NextMarker : undefined;
        } while (marker);
        return objects;
    }

    async uploadImage(filePath: string, report?: (message: string) => void): Promise<{ objectKey: string; url: string }> {
        const { config, credentials } = await this.required();
        if (!isImageFile(filePath)) {throw new Error('只能上传图片文件');}
        const stat = await fs.promises.stat(filePath);
        if (stat.size > MAX_IMAGE_SIZE) {throw new Error('图片大小不能超过 100 MB');}
        const objectKey = `${config.prefix}${path.basename(filePath)}`;
        const client = createCosClient(credentials);
        report?.(path.basename(filePath));
        await new Promise<void>((resolve, reject) => client.putObject({ Bucket: config.bucket, Region: config.region, Key: objectKey, Body: fs.createReadStream(filePath) }, (error) => error ? reject(error) : resolve()));
        return { objectKey, url: getObjectUrl(config, objectKey) };
    }

    static errorMessage(error: unknown): string { return getCosErrorMessage(error); }
}
