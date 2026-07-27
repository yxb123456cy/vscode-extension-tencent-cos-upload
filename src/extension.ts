
import * as vscode from 'vscode';
import { CosConfig, CosCredentials, GetBucketData, ImageObject } from './types';
import { ACTIVE_CONFIG_KEY, CONFIGS_KEY, MAX_IMAGE_SIZE, SECRET_KEY_PREFIX } from './constants';
import { createConfigId, createCosClient, getObjectUrl, isImageFile, normalizePrefix } from './utils';
import * as path from 'path';
import * as fs from 'fs';
import { SidebarProvider } from './sidebarProvider';
/** 使用Vscode加密存储API存储腾讯云访问所需双Key */
async function saveCosCredentials(context: vscode.ExtensionContext, configId: string, credentials: CosCredentials) {
	await context.secrets.store(
		`${SECRET_KEY_PREFIX}${configId}`,
		JSON.stringify(credentials)
	);
}
/** 根据configId来读取腾讯云访问所需双Key */
async function readCredentials(
	context: vscode.ExtensionContext,
	configId: string
): Promise<CosCredentials | undefined> {
	const value = await context.secrets.get(
		`${SECRET_KEY_PREFIX}${configId}`
	);
	if (!value) {
		return undefined;
	}
	try {
		return JSON.parse(value) as CosCredentials;
	} catch {
		return undefined;
	}
}

async function readConfigs(
	context: vscode.ExtensionContext
): Promise<CosConfig[]> {
	return context.globalState.get<CosConfig[]>(CONFIGS_KEY, []);
}
async function getRequiredConfig(
	context: vscode.ExtensionContext
): Promise<{
	config: CosConfig;
	credentials: CosCredentials;
} | undefined> {
	const config = await readActiveConfig(context);
	if (!config) {
		vscode.window.showWarningMessage(
			'请先配置腾讯云 COS。'
		);
		return undefined;
	}
	const credentials = await readCredentials(context, config.id);
	if (!credentials) {
		vscode.window.showWarningMessage(
			'当前 COS 配置缺少密钥，请重新配置。'
		);
		return undefined;
	}
	return {
		config,
		credentials
	};
}
function getCosErrorMessage(error: unknown): string {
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
async function readActiveConfig(
	context: vscode.ExtensionContext
): Promise<CosConfig | undefined> {
	const configs = await readConfigs(context);
	const activeId = context.globalState.get<string>(ACTIVE_CONFIG_KEY);
	return configs.find((config) => config.id === activeId) ?? configs[0];
}
async function configureCos(
	context: vscode.ExtensionContext
): Promise<void> {
	const configs = await readConfigs(context);
	const existing = await readActiveConfig(context);

	const name = await vscode.window.showInputBox({
		title: '配置腾讯云 COS',
		prompt: '请输入配置名称',
		value: existing?.name ?? '',
		placeHolder: '例如：个人图片仓库',
		validateInput: (value) => {
			return value.trim() ? undefined : '配置名称不能为空';
		}
	});

	if (name === undefined) {
		return;
	}

	const secretId = await vscode.window.showInputBox({
		title: '配置腾讯云 COS',
		prompt: '请输入 SecretId',
		value: existing
			? (await readCredentials(context, existing.id))?.secretId ?? ''
			: '',
		validateInput: (value) => {
			return value.trim() ? undefined : 'SecretId 不能为空';
		}
	});

	if (secretId === undefined) {
		return;
	}

	const secretKey = await vscode.window.showInputBox({
		title: '配置腾讯云 COS',
		prompt: '请输入 SecretKey',
		password: true,
		validateInput: (value) => {
			return value.trim() ? undefined : 'SecretKey 不能为空';
		}
	});

	if (secretKey === undefined) {
		return;
	}

	const region = await vscode.window.showInputBox({
		title: '配置腾讯云 COS',
		prompt: '请输入 Region',
		value: existing?.region ?? '',
		placeHolder: '例如：ap-guangzhou',
		validateInput: (value) => {
			return value.trim() ? undefined : 'Region 不能为空';
		}
	});

	if (region === undefined) {
		return;
	}

	const bucket = await vscode.window.showInputBox({
		title: '配置腾讯云 COS',
		prompt: '请输入 Bucket',
		value: existing?.bucket ?? '',
		placeHolder: '例如：example-1250000000',
		validateInput: (value) => {
			return value.trim() ? undefined : 'Bucket 不能为空';
		}
	});

	if (bucket === undefined) {
		return;
	}

	const prefix = await vscode.window.showInputBox({
		title: '配置腾讯云 COS',
		prompt: '请输入默认 Object 前缀，可为空',
		value: existing?.prefix ?? '',
		placeHolder: '例如：images/'
	});

	if (prefix === undefined) {
		return;
	}

	const configId = existing?.id ?? createConfigId();

	const newConfig: CosConfig = {
		id: configId,
		name: name.trim(),
		region: region.trim(),
		bucket: bucket.trim(),
		prefix: normalizePrefix(prefix)
	};

	const nextConfigs = existing
		? configs.map((item) =>
			item.id === existing.id ? newConfig : item
		)
		: [...configs, newConfig];

	await context.globalState.update(CONFIGS_KEY, nextConfigs);
	await context.globalState.update(ACTIVE_CONFIG_KEY, configId);

	await saveCosCredentials(context, configId, {
		secretId: secretId.trim(),
		secretKey: secretKey.trim()
	});

	vscode.window.showInformationMessage(
		`COS 配置“${newConfig.name}”已保存。`
	);
}
async function selectCosConfig(
	context: vscode.ExtensionContext
): Promise<void> {
	const configs = await readConfigs(context);
	if (configs.length === 0) {
		vscode.window.showWarningMessage(
			'当前没有 COS 配置，请先创建配置。'
		);
		return;
	}
	const active = await readActiveConfig(context);
	const selected = await vscode.window.showQuickPick(
		configs.map((config) => ({
			label: config.name,
			description: config.id === active?.id ? '当前配置' : '',
			detail: `${config.bucket} | ${config.region}`,
			config
		})),
		{
			title: '选择 COS 配置',
			placeHolder: '请选择要使用的配置'
		}
	);
	if (!selected) {
		return;
	}
	await context.globalState.update(
		ACTIVE_CONFIG_KEY,
		selected.config.id
	);
	vscode.window.showInformationMessage(
		`已切换到 COS 配置“${selected.config.name}”。`
	);
}

async function deleteCosConfig(
	context: vscode.ExtensionContext
): Promise<void> {
	const configs = await readConfigs(context);
	if (configs.length === 0) {
		vscode.window.showWarningMessage('当前没有 COS 配置。');
		return;
	}
	const selected = await vscode.window.showQuickPick(
		configs.map((config) => ({
			label: config.name,
			detail: `${config.bucket} | ${config.region}`,
			config
		})),
		{
			title: '删除 COS 配置',
			placeHolder: '请选择要删除的配置'
		}
	);
	if (!selected) {
		return;
	}
	const confirmation = await vscode.window.showWarningMessage(
		`确定删除配置“${selected.config.name}”吗？`,
		{ modal: true },
		'删除'
	);
	if (confirmation !== '删除') {
		return;
	}
	const nextConfigs = configs.filter(
		(config) => config.id !== selected.config.id
	);
	await context.globalState.update(CONFIGS_KEY, nextConfigs);
	await context.secrets.delete(
		`${SECRET_KEY_PREFIX}${selected.config.id}`
	);
	const active = await readActiveConfig(context);
	if (!active && nextConfigs.length > 0) {
		await context.globalState.update(
			ACTIVE_CONFIG_KEY,
			nextConfigs[0].id
		);
	} else if (nextConfigs.length === 0) {
		await context.globalState.update(ACTIVE_CONFIG_KEY, undefined);
	}
	vscode.window.showInformationMessage('COS 配置已删除。');
}

async function testCosConfig(
	context: vscode.ExtensionContext
): Promise<void> {
	const required = await getRequiredConfig(context);
	if (!required) {
		return;
	}
	const client = createCosClient(required.credentials);
	try {
		await vscode.window.withProgress(
			{
				location: vscode.ProgressLocation.Notification,
				title: '正在测试 COS 配置'
			},
			async () => {
				await new Promise<GetBucketData>((resolve, reject) => {
					client.getBucket(
						{
							Bucket: required.config.bucket,
							Region: required.config.region,
							Prefix: required.config.prefix
						},
						(error, data) => {
							if (error) {
								reject(error);
								return;
							}
							resolve(data as any);
						}
					);
				});
			}
		);

		vscode.window.showInformationMessage(
			`COS 配置“${required.config.name}”测试成功。`
		);
	} catch (error) {
		vscode.window.showErrorMessage(
			`COS 配置测试失败：${getCosErrorMessage(error)}`
		);
	}
}

async function uploadImage(
	context: vscode.ExtensionContext
): Promise<void> {
	const required = await getRequiredConfig(context);

	if (!required) {
		return;
	}

	const selected = await vscode.window.showOpenDialog({
		canSelectFiles: true,
		canSelectFolders: false,
		canSelectMany: false,
		openLabel: '上传图片',
		filters: {
			图片: [
				'png',
				'jpg',
				'jpeg',
				'gif',
				'webp',
				'bmp',
				'svg',
				'ico'
			]
		}
	});

	if (!selected || selected.length === 0) {
		return;
	}

	const filePath = selected[0].fsPath;

	if (!isImageFile(filePath)) {
		vscode.window.showErrorMessage(
			'只能上传 PNG、JPG、JPEG、GIF、WEBP、BMP、SVG 或 ICO 图片。'
		);

		return;
	}

	const stat = await vscode.workspace.fs.stat(selected[0]);

	if (stat.size > MAX_IMAGE_SIZE) {
		vscode.window.showErrorMessage(
			'图片大小不能超过 100 MB。'
		);

		return;
	}

	const objectKey = `${required.config.prefix}${path.basename(filePath)}`;
	const client = createCosClient(required.credentials);

	try {
		await vscode.window.withProgress(
			{
				location: vscode.ProgressLocation.Notification,
				title: '正在上传图片',
				cancellable: false
			},
			async (progress) => {
				progress.report({
					message: path.basename(filePath)
				});

				await new Promise<void>((resolve, reject) => {
					client.putObject(
						{
							Bucket: required.config.bucket,
							Region: required.config.region,
							Key: objectKey,
							Body: fs.createReadStream(filePath)
						},
						(error) => {
							if (error) {
								reject(error);
								return;
							}

							resolve();
						}
					);
				});
			}
		);

		const url = getObjectUrl(required.config, objectKey);

		const action = await vscode.window.showInformationMessage(
			`图片上传成功：${objectKey}`,
			'复制地址',
			'打开地址'
		);

		if (action === '复制地址') {
			await vscode.env.clipboard.writeText(url);
			vscode.window.showInformationMessage('图片地址已复制。');
		}

		if (action === '打开地址') {
			await vscode.env.openExternal(vscode.Uri.parse(url));
		}
	} catch (error) {
		vscode.window.showErrorMessage(
			`图片上传失败：${getCosErrorMessage(error)}`
		);
	}
}

async function listImages(
	context: vscode.ExtensionContext
): Promise<void> {
	const required = await getRequiredConfig(context);

	if (!required) {
		return;
	}

	const prefixInput = await vscode.window.showInputBox({
		title: '获取 COS 图片 Object',
		prompt: '请输入 Object 前缀，可为空',
		value: required.config.prefix,
		placeHolder: '例如：images/'
	});

	if (prefixInput === undefined) {
		return;
	}

	const prefix = normalizePrefix(prefixInput);
	const client = createCosClient(required.credentials);
	const objects: ImageObject[] = [];

	try {
		await vscode.window.withProgress(
			{
				location: vscode.ProgressLocation.Notification,
				title: '正在获取 COS 图片 Object'
			},
			async () => {
				let marker: string | undefined;

				do {
					const data = await new Promise<GetBucketData>(
						(resolve, reject) => {
							client.getBucket(
								{
									Bucket: required.config.bucket,
									Region: required.config.region,
									Prefix: prefix,
									Marker: marker
								},
								(error, result) => {
									if (error) {
										reject(error);
										return;
									}
									resolve(result as any);
								}
							);
						}
					);
					for (const item of data.Contents ?? []) {
						const key = item.Key ?? '';
						if (!key || !isImageFile(key)) {
							continue;
						}
						objects.push({
							key,
							size: item.Size ?? 0,
							lastModified: item.LastModified,
							etag: item.ETag
						});
					}
					marker = data.IsTruncated
						? data.NextMarker
						: undefined;
				} while (marker);
			}
		);

		if (objects.length === 0) {
			vscode.window.showInformationMessage(
				'当前配置下没有找到图片 Object。'
			);

			return;
		}

		const selected = await vscode.window.showQuickPick(
			objects.map((item) => ({
				label: `$(file-media) ${path.basename(item.key)}`,
				description: `${item.size} bytes`,
				detail: `${item.key}${item.lastModified ? ` | ${item.lastModified}` : ''}`,
				item
			})),
			{
				title: 'COS 图片 Object',
				placeHolder: '选择图片后复制地址或打开地址'
			}
		);

		if (!selected) {
			return;
		}

		const url = getObjectUrl(required.config, selected.item.key);

		const action = await vscode.window.showInformationMessage(
			selected.item.key,
			'复制地址',
			'打开地址'
		);

		if (action === '复制地址') {
			await vscode.env.clipboard.writeText(url);
			vscode.window.showInformationMessage('图片地址已复制。');
		}

		if (action === '打开地址') {
			await vscode.env.openExternal(vscode.Uri.parse(url));
		}
	} catch (error) {
		vscode.window.showErrorMessage(
			`获取图片 Object 失败：${getCosErrorMessage(error)}`
		);
	}
}
export function activate(context: vscode.ExtensionContext) {
	console.log('Congratulations, your extension "tencent-cos-upload" is now active!');
	const commands = [
		vscode.commands.registerCommand(
			'tencent-cos-upload.configureCos',
			() => configureCos(context)
		),
		vscode.commands.registerCommand(
			'tencent-cos-upload.selectCosConfig',
			() => selectCosConfig(context)
		),
		vscode.commands.registerCommand(
			'tencent-cos-upload.deleteCosConfig',
			() => deleteCosConfig(context)
		),
		vscode.commands.registerCommand(
			'tencent-cos-upload.testCosConfig',
			() => testCosConfig(context)
		),
		vscode.commands.registerCommand(
			'tencent-cos-upload.uploadImage',
			() => uploadImage(context)
		),
		vscode.commands.registerCommand(
			'tencent-cos-upload.listImages',
			() => listImages(context)
		)
	];
	context.subscriptions.push(...commands);
	const sidebarProvider = new SidebarProvider(context.extensionUri);
	// 注册 WebviewViewProvider，id 必须与 package.json 中 views 里的 id 一致
	context.subscriptions.push(
		/** 该注册WebViewProvidr必须要的两个参数：viewId: string, provider: vscode.WebviewViewProvider */
		/** viewId 必须与package.json中的views里的id配置一致； provider 可以通过创建Provider对象 */
		/** viewId：tencentCosUpload.sidebar  */
		vscode.window.registerWebviewViewProvider(
			SidebarProvider.viewType,
			sidebarProvider,
			// {
			// 	webviewOptions: {
			// 		retainContextWhenHidden: true
			// 	}
			// }
		)
	);
}

// This method is called when your extension is deactivated
export function deactivate() { }
