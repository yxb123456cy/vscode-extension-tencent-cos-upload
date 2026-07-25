export const CONFIGS_KEY = 'tencentCos.configs';
export const ACTIVE_CONFIG_KEY = 'tencentCos.activeConfigId';
export const SECRET_KEY_PREFIX = 'tencentCos.credentials.';

/** 设置可上传的最大图片文件大小 */
export const MAX_IMAGE_SIZE = 100 * 1024 * 1024;
/** 可支持的图片文件扩展名Set集合; */
export const IMAGE_EXTENSIONS = new Set([
    '.png',
    '.jpg',
    '.jpeg',
    '.gif',
    '.webp',
    '.bmp',
    '.svg',
    '.ico'
]);