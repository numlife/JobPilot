# JobPilot

JobPilot 是一个用于求职网申的浏览器扩展。录入一份简历，或从已经填写的网申采集资料，之后可以在其他公司的网申里预览并批量填写。资料可按岗位保存为不同版本。

## 下载与安装

总包内含 Chrome、Edge、Firefox 三个目录和中文使用说明。使用成品包无需安装 Node.js、Python 或 AI 模型。[下载三浏览器总包](https://github.com/numlife/JobPilot/releases/download/v1.1.0/jobpilot-v1.1.0-all-browsers.zip) · [版本说明与独立安装包](https://github.com/numlife/JobPilot/releases/tag/v1.1.0)

| 浏览器             | 加载方式                                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Chrome             | 打开 `chrome://extensions`，启用开发者模式，点击「加载已解压的扩展程序」，选择解压后的 `Chrome` 目录。                         |
| Edge               | 打开 `edge://extensions`，启用开发人员模式，点击「加载解压缩的扩展」，选择 `Edge` 目录。                                       |
| Firefox 128 及以上 | 打开 `about:debugging#/runtime/this-firefox`，点击「临时载入附加组件」，选择 `Firefox/manifest.json`。重启浏览器后需重新载入。 |

Chromium 和 Microsoft Edge 已通过浏览器测试。Firefox 已完成构建和清单检查，尚未实机验证。[完整安装说明](docs/INSTALL.md)

## 第一次填写网申

1. 在插件里打开 **控制台 → 个人资料**，设置或输入资料库口令。新建一份简历，填写基本信息、教育、工作或项目经历。也可以在已填好的网申编辑页打开插件，选择 **采集已填简历**，核对内容和归类后保存。
2. 在 **简历版本** 中，把要使用的简历设为默认。
3. 打开目标网申，点击插件的 **扫描并匹配**。在 **填写预览** 中核对、编辑并勾选字段，再点击 **填写选中项**。
4. 回到网页检查填写结果，并自行提交。需要恢复时，可在填写结果页执行撤销。

有多段教育或工作经历时，可在预览里为各字段选择资料来源。复杂控件、未归类字段和未展开的页面区域可能需要手动处理。[多步骤网申与常见问题](docs/INSTALL.md#常见问题)

## 资料与可选 AI

简历保存在当前浏览器的本地资料库。敏感字段和网页采集快照使用 AES-GCM 加密。换浏览器时可通过加密备份迁移。

基础采集、匹配与填写可离线使用。开启 AI 辅助后，扩展通过本机服务向配置的模型提供字段描述和候选证据。网页采集项仅提供字段类型和证据编号，填写值在本机还原。需要使用 AI 时，先配置模型连接并启动本机服务，再在扩展设置中打开「启用 AI 辅助匹配」。[AI 服务配置](docs/ENVIRONMENT.md#4-python-环境ai-服务)

## 从源码构建

使用 Node.js（版本需满足 `package.json` 及锁定依赖的运行要求）和仓库指定的 pnpm 版本。在项目根目录执行：

```bash
pnpm install --frozen-lockfile
pnpm build:all
pnpm typecheck
pnpm lint
pnpm test
pnpm check:permissions
```

产物位于 `apps/extension/.output/` 下的 `chrome-mv3`、`edge-mv3` 和 `firefox-mv3`。Windows 可执行 `pnpm package:all` 生成发布用 ZIP。浏览器测试和 AI 测试的准备步骤见开发环境说明。[开发环境](docs/ENVIRONMENT.md) · [更新记录](CHANGELOG.md) · [架构设计](PROJECT_SPEC.md)

## 授权

本项目目前未采用开源许可证。商用、再分发或其他授权请联系仓库所有者。
