# JobPilot 功能分析与 v1.1.0 交付报告

日期：2026-11-11；分析基于当前工作区的实际代码和本次运行的测试。

## 原有功能是否完成

原项目已有可运行的「资料库 → 扫描 → 匹配 → 预览 → 填写 → 回读校验/撤销」主链路，但不能据此认定任意网申都可无误填写。

| 用户关心的功能                 | 原有实现                                                                                                  | 实际判断与边界                                                                                                       |
| ------------------------------ | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 识别网页字段                   | `scanner/scanner.ts`、`labels.ts`、`visibility.ts`                                                        | 已实现表单控件扫描、标签阶梯、区块、动态稳定等待、危险字段过滤、开放 Shadow DOM；不是整个网页的视觉理解/OCR          |
| 按自己的模板填写               | `core/profile/models.ts`、`core/matching/*`、`FillPage.tsx`                                               | 如果模板指个人资料/多份简历版本，已实现。没有完整的用户自定义每站规则/字段映射模板编辑器；站点映射学习是自动累积方式 |
| 不确定内容用 AI 判断           | `background/match-service.ts`、`infra/ai/client.ts`、`apps/ai-service/app/providers/openai_compatible.py` | 有可选 AI 证据选择、输出契约校验和失败降级；默认不启用。需另开本地服务和配置模型，不是安装后自带模型                 |
| 自动填写与校验                 | `background/fill-service.ts`、`filler/strategies.ts`                                                      | 已实现原生控件、部分 React/Vue 和自定义下拉，用户确认后写入，回读并支持撤销；没有提交链路                            |
| 扫描已填网页并保存简历         | 原普通扫描只输出 `hasValue`                                                                               | 原来未实现；不会把现有 input/textarea 的值写入资料库                                                                 |
| 从一家公司采集、复用到其他公司 | 缺少反向采集和保存流程                                                                                    | 原来未形成闭环，本次已补齐                                                                                           |

原有 Tier2「语义」实际使用字符/词元相似度和区块先验；不能等同于真实大模型理解。现有标注集本地匹配为 **66/72（91.7%）**，这是脱敏测试集指标，不能外推到任意网站。AI 测试使用 fake/stub Provider；本次没有连接真实模型，不能声称真实模型的准确率或时延已验证。

## 本次实现

1. Popup 新增 **采集已填简历**。通过 tabId 保留原网页目标，打开独立的解锁/采集页面。
2. 显式采集读取可见控件的当前值，包括 readonly/disabled；下拉和单选/复选保存显示文字。普通扫描不增加原文值字段。
3. 预览页展示内容，支持修改、取消勾选、搜索字段归类。规则不确定的字段保留为未归类；用户确认后才参与匹配。
4. 支持在原网页切换步骤后继续采集。完全相同的标签/区块/值不重复加入；不同值保留为不同候选，由用户取舍。
5. 确认保存创建独立版本，整份采集快照 AES-GCM 加密，Profile 与快照写入同一事务。复制、导出/备份、导入、删除和安全重置包含采集资料。
6. 已确认概念加入本地证据索引，复用原有匹配和填表引擎。多条经历保留多个候选，填写预览可选择资料来源；采集证据不再仅限于前两条。
7. 版本页/个人资料页提供查看采集内容入口；修改后另存新版本。完整度计算纳入已归类的采集字段。
8. 新增敏感字段集中登记；Background 校验消息来自本扩展页，禁止网页内容脚本调用资料保存/读取接口。
9. Chrome、Edge、Firefox 统一升到 v1.1.0，新增三浏览器总包、独立包、中文说明与 SHA-256 校验清单。

采集证据向 AI 只提供固定字段类型描述和 evidenceId，不提供采集原始值、标签、区块或网址；原始值由本地还原。新增功能没有外发采集原文的路径，也没有新增依赖或站点权限。

## 验收与回归

本次实际运行结果：

| 命令                                   | 结果                                                                                     |
| -------------------------------------- | ---------------------------------------------------------------------------------------- |
| `pnpm typecheck`                       | shared、extension 均通过                                                                 |
| `pnpm lint`                            | ESLint 无错误，Prettier 全部匹配                                                         |
| `pnpm test:coverage`                   | shared **10 passed**；extension **150 passed**；0 failed                                 |
| 覆盖率（当前配置下的 TS 行覆盖）       | extension **71.75%**；core 合计 **91.75%**；shared **100%**。不包含 React TSX 的覆盖统计 |
| `pnpm --filter @jobpilot/shared build` | 7 个 JSON Schema 重新生成，API schema 内容未改变                                         |
| `pnpm ai:test`                         | **55 passed / 0 failed，0.42s**，有 1 条既有 Starlette/httpx 弃用提示                    |
| `pnpm test:e2e`                        | **17 passed / 0 failed**，包含新增采集闭环和 Edge 实机 2 条                              |
| `pnpm build:all`                       | Chrome、Edge、Firefox 均成功，单套约 1.05 MB                                             |
| `pnpm check:permissions`               | 三套均符合原权限基线                                                                     |
| `pnpm check:boundaries`                | 无分层违规                                                                               |
| `pnpm package:all`                     | 三个独立包、一个总包和校验清单生成；zip 内清单与 v1.1.0 一致                             |

新增单元测试共 26 条：采集控件/危险项/超限/Shadow DOM 4 条，存储/复用/备份/锁定/回滚/旧版兼容 7 条，采集服务异常与超时 10 条，消息来源/保存/版本管理/安全设置回归 5 条。

新增浏览器用例使用本地脱敏 fixture：

```text
示例 A 已填写编辑表单
→ 采集 8 项（含只读姓名、选项文本、3 条学校）
→ 修改邮箱，重复扫描保留新候选，排除不需要的旧值
→ 确认保存 → 重新打开仍可读回
→ 示例 B 空白网申（字段名称与 select/radio 编码不同）
→ 匹配 → 选择第 3 条学校 → 填写成功
→ 两个网页 submit 计数均为 0；密码/验证码未被读取或填写
```

中途发现并修正了消息来源校验：扩展页本身也可能带 `sender.tab`，不能用“是否有 tab”区分网页脚本。现改为扩展 ID + 扩展 URL 前缀，附有回归测试。
首次全量 E2E 使用了此前构建的旧 Edge 产物，因此有 2 条失败；最终统一重建三个目标后全量重跑通过。

## 新增文件

以下路径均相对项目根目录。

| 文件                                                              | 作用                                      |
| ----------------------------------------------------------------- | ----------------------------------------- |
| `apps/extension/src/core/profile/capture.ts`                      | 采集契约、预算和概念建议                  |
| `apps/extension/src/core/profile/sensitive.ts`                    | 敏感字段集中登记                          |
| `apps/extension/src/core/matching/captured-evidence.ts`           | 采集事实加入匹配索引，AI 只获类型描述     |
| `apps/extension/src/scanner/capture.ts`                           | 显式只读采集控件值                        |
| `apps/extension/src/scanner/scanner-tree.ts`                      | 从原扫描器拆出的遍历/稳定性等待，共享逻辑 |
| `apps/extension/src/application/capture-service.ts`               | 解锁检查、按需注入、响应校验、超时        |
| `apps/extension/src/infra/db/captured-resume-store.ts`            | 加密快照存取与归属校验                    |
| `apps/extension/src/ui/features/capture/CapturePage.tsx`          | 采集/核对/选择/保存页面                   |
| `apps/extension/src/ui/features/capture/CaptureConceptPicker.tsx` | 中文归类搜索和选择                        |
| `apps/extension/tests/unit/capture-scanner.test.ts`               | 采集扫描回归                              |
| `apps/extension/tests/unit/captured-profile.test.ts`              | 加密保存、备份、复用和事务回滚            |
| `apps/extension/tests/unit/capture-service.test.ts`               | 服务成功/失败/超时路径                    |
| `apps/extension/tests/unit/background-handlers.test.ts`           | 来源校验与原资料/安全消息回归             |
| `e2e/fixtures/capture-source.html`、`capture-target.html`         | 脱敏源/目标页面                           |
| `e2e/specs/capture.spec.ts`                                       | 采集到填表的浏览器闭环                    |
| `scripts/package-bundle.mjs`                                      | 合成三浏览器总包并计算校验值              |
| `docs/INSTALL.md`                                                 | 用户安装与使用说明                        |
| `docs/adr/0009-captured-resume-snapshot.md`                       | 快照存储与隐私边界决策                    |
| 本报告                                                            | 功能核验和阶段交付记录                    |

## 修改文件

| 文件/模块                                                                           | 变更原因                                            |
| ----------------------------------------------------------------------------------- | --------------------------------------------------- |
| `core/profile/models.ts`、`completeness.ts`                                         | 可选 capturedFields 与完整度                        |
| `core/matching/evidence.ts`                                                         | 接入采集候选、保留更多候选、构造无原文 AI 证据      |
| `scanner/scanner.ts`、`entrypoints/scanner.ts`                                      | 复用安全过滤，增加显式采集分支；原扫描契约不变      |
| `application/profile-service.ts`、`infra/db/repositories/profile-repository.ts`     | 创建采集版本及快照生命周期                          |
| `infra/crypto/field-cipher.ts`、`packages/shared/src/contracts/profile.ts`          | 集中敏感字段与采集内容加密登记                      |
| `infra/messaging/protocol.ts`、`entrypoints/background/handlers.ts`、`container.ts` | 三个新消息、来源校验、服务装配                      |
| `entrypoints/popup/App.tsx`、`dashboard/App.tsx`                                    | 用户采集入口与受解锁保护的路由                      |
| `ui/features/resume/ResumePage.tsx`、`profile/ProfilePage.tsx`                      | 查看采集字段入口与数量提示                          |
| `ui/features/fill/FillPage.tsx`                                                     | 资料来源选择器                                      |
| `package.json`、`apps/extension/package.json`、`wxt.config.ts`                      | 版本和总包脚本                                      |
| `eslint.config.mjs`、`.prettierignore`                                              | 排除已有 release 构建产物，避免压缩 JS 被当源码检查 |
| `README.md`、`PROJECT_SPEC.md`、`PROJECT_STATUS.md`                                 | 同步能力、边界与验收                                |

## 仍有的边界与待办

- **不是任意网页全自动迁移**。需要已渲染的编辑表单；纯文本预览页、闭合 Shadow DOM、跨域 iframe 和未渲染内容不保证支持。现有 iframe 遍历还受跨文档 DOM 类型判断限制，不能宣传完整 iframe 覆盖。
- 多段经历只保留候选，不自动建立学校/专业/时间等字段间的经历实体对应。用户应逐项选择；不会替网页添加区块、翻页或提交。
- 自定义组件、复选多选在目标网站上的映射可能需要手动修改预览；没有任意组件适配保证。
- 未归类项保存但不自动复用；当前没有每站自定义模板编辑器。docx/pdf 简历解析仍未实现。
- 原有手动资料进入 AI 的脱敏主要覆盖手机、邮箱、证件号等列举概念；不能据此保证自由文本中的姓名、地址等已经全面脱敏。新采集路径采用不向 AI 提供原文的策略，但未全面重写旧 AI 证据策略。
- 持久采集快照加密；运行时预览有明文，原有匹配/撤销会话仍使用 storage.session。锁定不是清除所有已打开页面内存的机制。
- Firefox 已构建并审计，但本次未实机运行、未商店签名；临时加载重启后需重新载入。构建工具仍提示 Firefox 新扩展商店数据收集声明待补，这是后续正式上架工作。
- 新增文件和拆分后的 scanner 均不超过 300 行；项目原有部分大文件仍超过规范长度，未在本需求中全面重构。

## 文档更新与交付

README 增加采集与三浏览器总包入口；SPEC 补充本地采集契约、消息、加密和验收；STATUS 记录 v1.1.0；ADR-0009 记录不伪造结构化经历、加密快照和 AI 边界。

成品为 `release/jobpilot-v1.1.0-all-browsers.zip`，以及对应 Chrome/Edge/Firefox 独立 zip。详见 [安装与使用说明](INSTALL.md)。安装包不含真实简历、API Key、模型权重或 Python 环境。
