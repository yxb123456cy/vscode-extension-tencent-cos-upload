
import * as vscode from 'vscode';
import { CosConfig, CosCredentials } from './types';
import { ACTIVE_CONFIG_KEY, CONFIGS_KEY, SECRET_KEY_PREFIX } from './constants';
import { createConfigId, normalizePrefix } from './utils';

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


export function activate(context: vscode.ExtensionContext) {
	console.log('Congratulations, your extension "tencent-cos-upload" is now active!');
	const disposable = vscode.commands.registerCommand('tencent-cos-upload.helloWorld', async () => {
		const c: CosCredentials = {
			secretId: "docker",
			secretKey: "docker"
		};
		await saveCosCredentials(context, "docker123456", c);
		const res = await readCredentials(context, "docker123456");
		vscode.window.showInformationMessage('Hello World from tencent-cos-upload!');
		if (res !== undefined) {
			vscode.window.showWarningMessage(`读取腾讯云双Key成功: ${JSON.stringify(res)}`);
		}
	});
	const commands = [
		vscode
			.commands.registerCommand('tencent-cos-upload.configureCos', () => configureCos(context))
	];

	context.subscriptions.push(disposable, ...commands);
}

// This method is called when your extension is deactivated
export function deactivate() { }
