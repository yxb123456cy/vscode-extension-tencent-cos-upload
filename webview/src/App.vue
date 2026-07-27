<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Message, Modal } from '@arco-design/web-vue';
import {
    onMessage,
    postMessage,
    buildObjectUrl,
    fileName,
    fileExt,
    formatSize,
    formatTime,
    type CosConfig,
    type ImageObject
} from './vscode';

const activeTab = ref('gallery');
const configs = ref<CosConfig[]>([]);
const activeConfigId = ref<string>();
const objects = ref<ImageObject[]>([]);
const connected = ref(false);
const loading = ref(false);
const keyword = ref('');
const showAddForm = ref(false);
const preview = ref<{ visible: boolean; url: string; name: string }>({ visible: false, url: '', name: '' });
const uploadResult = ref<{ objectKey: string; url: string; time: number }>();
const form = ref({ name: '', secretId: '', secretKey: '', region: '', bucket: '', prefix: '' });

const activeConfig = computed(() => configs.value.find((config) => config.id === activeConfigId.value));

const filteredObjects = computed(() => {
    const word = keyword.value.trim().toLowerCase();
    const list = word ? objects.value.filter((item) => item.key.toLowerCase().includes(word)) : objects.value;
    return list.map((item) => ({
        ...item,
        name: fileName(item.key),
        ext: fileExt(item.key),
        url: buildObjectUrl(activeConfig.value, item.key),
        sizeText: formatSize(item.size),
        timeText: formatTime(item.lastModified)
    }));
});

function refresh(): void {
    loading.value = true;
    postMessage('refresh');
    if (activeConfig.value) loadImages();
}

function loadImages(): void {
    if (!activeConfig.value) return;
    loading.value = true;
    postMessage('list-images');
}

function selectConfig(id: string): void {
    if (id === activeConfigId.value) return;
    postMessage('select-config', { id });
}

function submitConfig(): void {
    if (!form.value.name || !form.value.secretId || !form.value.secretKey || !form.value.region || !form.value.bucket) {
        Message.warning('请完整填写配置信息');
        return;
    }
    postMessage('save-config', form.value);
    form.value = { name: '', secretId: '', secretKey: '', region: '', bucket: '', prefix: '' };
    showAddForm.value = false;
}

function deleteConfig(config: CosConfig): void {
    Modal.warning({
        title: '删除存储配置',
        content: `确定删除“${config.name}”吗？此操作不可恢复。`,
        hideCancel: false,
        onOk: () => postMessage('delete-config', { id: config.id })
    });
}

function uploadImage(): void {
    postMessage('upload-image');
}

function openPreview(item: { url: string; name: string }): void {
    preview.value = { visible: true, url: item.url, name: item.name };
}

async function copyUrl(url: string): Promise<void> {
    try {
        await navigator.clipboard.writeText(url);
        Message.success('链接已复制');
    } catch {
        Message.error('复制失败');
    }
}

function openExternal(url: string): void {
    postMessage('open-external', { url });
}

async function copyUploadUrl(): Promise<void> {
    if (uploadResult.value) await copyUrl(uploadResult.value.url);
}

onMounted(() => {
    onMessage((message) => {
        if (message.type === 'initialized') {
            configs.value = message.payload?.configs ?? [];
            activeConfigId.value = message.payload?.activeConfigId;
            connected.value = true;
            loading.value = false;
            if (activeConfig.value && !objects.value.length) loadImages();
        }
        if (message.type === 'images') {
            objects.value = message.payload?.objects ?? [];
            loading.value = false;
        }
        if (message.type === 'upload-success') {
            const result = message.payload?.result;
            if (result) uploadResult.value = { ...result, time: Date.now() };
            Message.success('上传成功');
            activeTab.value = 'gallery';
            loadImages();
        }
        if (message.type === 'operation-success') {
            Message.success(message.payload?.message ?? '操作成功');
        }
        if (message.type === 'error') {
            loading.value = false;
            Message.error(message.payload?.message ?? '操作失败');
        }
    });
    postMessage('ready');
});
</script>

<template>
    <div class="cos-app">
        <header class="app-header">
            <div class="brand">
                <div class="brand-icon">COS</div>
                <div class="brand-meta">
                    <div class="brand-title">腾讯云图床</div>
                    <div class="brand-sub" :class="{ online: connected }">
                        <span class="dot"></span>{{ connected ? (activeConfig?.name ?? '未选择配置') : '连接中…' }}
                    </div>
                </div>
            </div>
            <a-space :size="2">
                <a-tooltip content="上传图片">
                    <a-button type="text" size="small" :disabled="!activeConfig" @click="uploadImage">
                        <template #icon><icon-upload /></template>
                    </a-button>
                </a-tooltip>
                <a-tooltip content="刷新">
                    <a-button type="text" size="small" @click="refresh">
                        <template #icon><icon-refresh :spin="loading" /></template>
                    </a-button>
                </a-tooltip>
            </a-space>
        </header>

        <a-tabs v-model:active-key="activeTab" class="main-tabs" size="small">
            <a-tab-pane key="gallery" title="图库">
                <div class="tab-body">
                    <template v-if="!activeConfig">
                        <a-empty description="还没有可用的存储配置">
                            <a-button type="primary" size="small" @click="activeTab = 'settings'">前往设置</a-button>
                        </a-empty>
                    </template>
                    <template v-else>
                        <div class="gallery-toolbar">
                            <a-input v-model="keyword" allow-clear placeholder="搜索图片" size="small" class="search">
                                <template #prefix><icon-search /></template>
                            </a-input>
                            <a-button type="primary" size="small" @click="uploadImage">
                                <template #icon><icon-plus /></template>上传
                            </a-button>
                        </div>

                        <a-alert v-if="uploadResult" type="success" class="upload-tip">
                            <div class="upload-tip-body">
                                <span class="upload-tip-name">{{ fileName(uploadResult.objectKey) }}</span>
                                <a-space :size="4">
                                    <a-link @click="copyUploadUrl">复制链接</a-link>
                                    <a-link @click="openExternal(uploadResult.url)">打开</a-link>
                                </a-space>
                            </div>
                        </a-alert>

                        <a-spin :loading="loading" class="gallery-spin">
                            <div v-if="filteredObjects.length" class="gallery-grid">
                                <div v-for="item in filteredObjects" :key="item.key" class="image-card" @click="openPreview(item)">
                                    <div class="thumb">
                                        <img :src="item.url" :alt="item.name" loading="lazy" />
                                        <span class="ext-badge">{{ item.ext }}</span>
                                        <div class="thumb-actions" @click.stop>
                                            <a-tooltip content="复制链接">
                                                <span class="icon-btn" @click="copyUrl(item.url)"><icon-copy /></span>
                                            </a-tooltip>
                                            <a-tooltip content="浏览器打开">
                                                <span class="icon-btn" @click="openExternal(item.url)"><icon-launch /></span>
                                            </a-tooltip>
                                        </div>
                                    </div>
                                    <div class="image-info">
                                        <div class="image-name" :title="item.name">{{ item.name }}</div>
                                        <div class="image-meta">{{ item.sizeText }}<span v-if="item.timeText"> · {{ item.timeText }}</span></div>
                                    </div>
                                </div>
                            </div>
                            <a-empty v-else :description="keyword ? '没有匹配的图片' : '这个存储桶还没有图片'">
                                <a-button v-if="!keyword" type="primary" size="small" @click="uploadImage">上传第一张</a-button>
                            </a-empty>
                        </a-spin>
                    </template>
                </div>
            </a-tab-pane>

            <a-tab-pane key="settings" title="设置">
                <div class="tab-body">
                    <div class="settings-head">
                        <span class="settings-title">存储配置</span>
                        <a-button size="mini" type="outline" @click="showAddForm = !showAddForm">
                            <template #icon><icon-plus v-if="!showAddForm" /><icon-minus v-else /></template>
                            {{ showAddForm ? '收起' : '新增' }}
                        </a-button>
                    </div>

                    <a-form v-if="showAddForm" :model="form" layout="vertical" size="small" class="config-form">
                        <a-form-item label="名称"><a-input v-model="form.name" placeholder="便于识别的名称" /></a-form-item>
                        <a-form-item label="SecretId"><a-input v-model="form.secretId" placeholder="访问密钥 ID" /></a-form-item>
                        <a-form-item label="SecretKey"><a-input-password v-model="form.secretKey" placeholder="访问密钥 Key" /></a-form-item>
                        <a-form-item label="所属地域"><a-input v-model="form.region" placeholder="如 ap-guangzhou" /></a-form-item>
                        <a-form-item label="存储桶"><a-input v-model="form.bucket" placeholder="如 example-1250000000" /></a-form-item>
                        <a-form-item label="存储路径"><a-input v-model="form.prefix" placeholder="可选，如 images/" /></a-form-item>
                        <a-button type="primary" long size="small" @click="submitConfig">保存配置</a-button>
                    </a-form>

                    <div v-if="configs.length" class="config-list">
                        <div
                            v-for="config in configs"
                            :key="config.id"
                            class="config-item"
                            :class="{ active: config.id === activeConfigId }"
                            @click="selectConfig(config.id)"
                        >
                            <div class="config-radio"><span class="radio-dot"></span></div>
                            <div class="config-detail">
                                <div class="config-name">
                                    {{ config.name }}
                                    <a-tag v-if="config.id === activeConfigId" size="small" color="green">使用中</a-tag>
                                </div>
                                <div class="config-desc">{{ config.bucket }} · {{ config.region }}</div>
                            </div>
                            <a-space :size="2" @click.stop>
                                <a-tooltip content="测试连接">
                                    <a-button type="text" size="mini" @click="postMessage('test-config')">
                                        <template #icon><icon-experiment /></template>
                                    </a-button>
                                </a-tooltip>
                                <a-tooltip content="删除">
                                    <a-button type="text" size="mini" status="danger" @click="deleteConfig(config)">
                                        <template #icon><icon-delete /></template>
                                    </a-button>
                                </a-tooltip>
                            </a-space>
                        </div>
                    </div>
                    <a-empty v-else description="添加一个配置即可开始使用" />
                </div>
            </a-tab-pane>
        </a-tabs>

        <a-modal v-model:visible="preview.visible" :title="preview.name" :footer="false" width="90%" modal-class="preview-modal">
            <img :src="preview.url" :alt="preview.name" class="preview-image" />
            <div class="preview-actions">
                <a-button size="small" @click="copyUrl(preview.url)">
                    <template #icon><icon-copy /></template>复制链接
                </a-button>
                <a-button size="small" type="primary" @click="openExternal(preview.url)">
                    <template #icon><icon-launch /></template>浏览器打开
                </a-button>
            </div>
        </a-modal>
    </div>
</template>
