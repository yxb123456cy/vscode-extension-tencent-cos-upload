import * as path from 'path';
import { IMAGE_EXTENSIONS } from '../constants';
import { CosConfig } from '../types';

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