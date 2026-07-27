import * as vscode from 'vscode';
import { SidebarProvider } from './sidebarProvider';
import { CosService } from './services/cosService';

async function configureCos(service: CosService): Promise<void> {
    const input = await collectConfigInput();
    if (!input) {return;}
    try {
        const config = await service.saveConfig(input);
        vscode.window.showInformationMessage(`COS 配置“${config.name}”已保存。`);
    } catch (error) {
        vscode.window.showErrorMessage(`保存 COS 配置失败：${CosService.errorMessage(error)}`);
    }
}

async function collectConfigInput(): Promise<Parameters<CosService['saveConfig']>[0] | undefined> {
    const ask = async (prompt: string, options: vscode.InputBoxOptions = {}): Promise<string | undefined> => vscode.window.showInputBox({ title: '配置腾讯云 COS', prompt, ...options, validateInput: (value) => value.trim() ? undefined : '此项不能为空' });
    const name = await ask('请输入配置名称', { placeHolder: '例如：个人图片仓库' });
    if (name === undefined) {return undefined;}
    const secretId = await ask('请输入 SecretId');
    if (secretId === undefined) {return undefined;}
    const secretKey = await ask('请输入 SecretKey', { password: true });
    if (secretKey === undefined) {return undefined;}
    const region = await ask('请输入 Region', { placeHolder: '例如：ap-guangzhou' });
    if (region === undefined) {return undefined;}
    const bucket = await ask('请输入 Bucket', { placeHolder: '例如：example-1250000000' });
    if (bucket === undefined) {return undefined;}
    const prefix = await vscode.window.showInputBox({ title: '配置腾讯云 COS', prompt: '请输入默认 Object 前缀，可为空', placeHolder: '例如：images/' });
    if (prefix === undefined) {return undefined;}
    return { name, secretId, secretKey, region, bucket, prefix };
}

async function selectCosConfig(service: CosService): Promise<void> {
    const configs = service.getConfigs();
    if (!configs.length) { vscode.window.showWarningMessage('当前没有 COS 配置，请先创建配置。'); return; }
    const selected = await vscode.window.showQuickPick(configs.map((config) => ({ label: config.name, detail: `${config.bucket} | ${config.region}`, config })), { title: '选择 COS 配置' });
    if (!selected) {return;}
    await service.selectConfig(selected.config.id);
    vscode.window.showInformationMessage(`已切换到 COS 配置“${selected.config.name}”。`);
}

async function deleteCosConfig(service: CosService): Promise<void> {
    const configs = service.getConfigs();
    if (!configs.length) { vscode.window.showWarningMessage('当前没有 COS 配置。'); return; }
    const selected = await vscode.window.showQuickPick(configs.map((config) => ({ label: config.name, detail: `${config.bucket} | ${config.region}`, config })), { title: '删除 COS 配置' });
    if (!selected) {return;}
    const confirm = await vscode.window.showWarningMessage(`确定删除配置“${selected.config.name}”吗？`, { modal: true }, '删除');
    if (confirm !== '删除') {return;}
    await service.deleteConfig(selected.config.id);
    vscode.window.showInformationMessage('COS 配置已删除。');
}

async function testCosConfig(service: CosService): Promise<void> {
    try {
        await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: '正在测试 COS 配置' }, () => service.testActiveConfig());
        vscode.window.showInformationMessage('COS 配置测试成功。');
    } catch (error) { vscode.window.showErrorMessage(`COS 配置测试失败：${CosService.errorMessage(error)}`); }
}

async function uploadImage(service: CosService): Promise<void> {
    const selected = await vscode.window.showOpenDialog({ canSelectFiles: true, canSelectFolders: false, canSelectMany: false, openLabel: '上传图片', filters: { 图片: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico'] } });
    if (!selected?.[0]) {return;}
    try {
        const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: '正在上传图片', cancellable: false }, (progress) => service.uploadImage(selected[0].fsPath, (message) => progress.report({ message })));
        const action = await vscode.window.showInformationMessage(`图片上传成功：${result.objectKey}`, '复制地址', '打开地址');
        if (action === '复制地址') {await vscode.env.clipboard.writeText(result.url);}
        if (action === '打开地址') {await vscode.env.openExternal(vscode.Uri.parse(result.url));}
    } catch (error) { vscode.window.showErrorMessage(`图片上传失败：${CosService.errorMessage(error)}`); }
}

async function listImages(service: CosService): Promise<void> {
    try {
        const objects = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: '正在获取 COS 图片 Object' }, () => service.listImages());
        if (!objects.length) { vscode.window.showInformationMessage('当前配置下没有找到图片 Object。'); return; }
        const selected = await vscode.window.showQuickPick(objects.map((item) => ({ label: `$(file-media) ${item.key}`, description: `${item.size} bytes`, detail: item.lastModified, item })), { title: 'COS 图片 Object' });
        if (!selected) {return;}
        vscode.window.showInformationMessage(`Object：${selected.item.key}`);
    } catch (error) { vscode.window.showErrorMessage(`获取图片 Object 失败：${CosService.errorMessage(error)}`); }
}

export function activate(context: vscode.ExtensionContext): void {
    const service = new CosService(context);
    context.subscriptions.push(
        vscode.commands.registerCommand('tencent-cos-upload.configureCos', () => configureCos(service)),
        vscode.commands.registerCommand('tencent-cos-upload.selectCosConfig', () => selectCosConfig(service)),
        vscode.commands.registerCommand('tencent-cos-upload.deleteCosConfig', () => deleteCosConfig(service)),
        vscode.commands.registerCommand('tencent-cos-upload.testCosConfig', () => testCosConfig(service)),
        vscode.commands.registerCommand('tencent-cos-upload.uploadImage', () => uploadImage(service)),
        vscode.commands.registerCommand('tencent-cos-upload.listImages', () => listImages(service)),
        vscode.window.registerWebviewViewProvider(SidebarProvider.viewType, new SidebarProvider(context.extensionUri, context, service))
    );
}

export function deactivate(): void { /* resources are disposed by VS Code */ }
