/** 类型接口：腾讯云COS配置 */
export interface CosConfig {
    id: string;
    name: string;
    region: string;
    bucket: string;
    prefix: string;
}
/** 类型接口：腾讯云权限双Key */
export interface CosCredentials {
    secretId: string;
    secretKey: string;
}
/** 类型接口：图片对象 */
export interface ImageObject {
    key: string;
    size: number;
    lastModified?: string;
    etag?: string;
}
/** 类型接口：图片对象 */
export interface CosObject {
    Key?: string;
    Size?: number;
    LastModified?: string;
    ETag?: string;
}
/** 类型接口：单个存储桶下其图片对象数据 */
export interface GetBucketData {
    Contents?: CosObject[];
    IsTruncated?: boolean;
    NextMarker?: string;
}