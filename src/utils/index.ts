import * as path from 'path';
import { IMAGE_EXTENSIONS } from '../constants';
import { CosConfig, CosCredentials } from '../types';
import COS from 'cos-nodejs-sdk-v5';

/** 判断是否为图片文件; */
export function isImageFile(filePath: string): boolean {
    return IMAGE_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

/** 前缀处理; */
export function normalizePrefix(prefix: string): string {
    const value = prefix.trim();
    if (!value) {
        return '';
    }
    return value.endsWith('/') ? value : `${value}/`;
}

/** 生成一份腾讯云COS配置对象所需要的Id */
export function createConfigId(): string {
    return `config-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** 根据Key拼接出对应的图片文件腾讯云COS访问链接 */
export function getObjectUrl(config: CosConfig, key: string): string {
    return `https://${config.bucket}.cos.${config.region}.myqcloud.com/${key
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;
}
/** 创建腾讯云COS客户端; */
export function createCosClient(credentials: CosCredentials): COS {
    return new COS({
        SecretId: credentials.secretId,
        SecretKey: credentials.secretKey
    });
}
/** 错误message处理 */
export function getCosErrorMessage(error: unknown): string {
    if (error instanceof Error && error.message) {
        return error.message;
    }

    if (typeof error === 'object' && error !== null) {
        const value = error as {
            error?: string;
            Message?: string;
            Code?: string;
        };

        return value.Message ?? value.error ?? value.Code ?? '未知错误';
    }

    return '未知错误';
}