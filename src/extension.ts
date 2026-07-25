
import * as vscode from 'vscode';
import { CosCredentials } from './types';
import { SECRET_KEY_PREFIX } from './constants';
import { createConfigId } from './utils';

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

	context.subscriptions.push(disposable);
}

// This method is called when your extension is deactivated
export function deactivate() { }
