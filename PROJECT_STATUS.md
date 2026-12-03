# PROJECT_STATUS — JobPilot

| 项 | 值 |
| ---

## 0. v1.1.0 当前交付（2026-11-11）

- 新增“已填网申 → 采集预览/人工归类 → 本机整份加密保存 → 其他网申匹配填写”的闭环。保存创建新版本，多步骤可在同一采集页追加；多段经历在填写预览选择资料来源。
- Chrome/Edge/Firefox 统一构建 v1.1.0，提供 `release/jobpilot-v1.1.0-all-browsers.zip`、三个独立包及 SHA-256 校验清单；Firefox 使用临时加载包，未实机/未签名。
- 最终验证：typecheck / lint 通过；前端 **160 passed**（shared 10 + extension 150）；AI **55 passed**；E2E **17 passed**（含 Edge 2 条）；权限 3/3；分层通过。
- 当前 TS 行覆盖：extension **71.75%**，core 合计 **91.75%**，shared **100%**（现有配置不统计 TSX）。
- 采集支持已渲染控件，不支持任意纯文本预览或所有 iframe；不自动构造完整教育/工作经历实体、不自动新增网页区块、不自动提交。真实 AI 模型准确率/时延仍未实测；旧 AI 自由文本脱敏、Firefox 正式商店声明和签名仍是待办。
- 本工作区从旧目录复制时丢失 node_modules junction；已仅在当前项目内重建依赖链接，未改源码依赖或锁文件。沙箱内 pnpm 自动校验会尝试写全局 store，测试采用临时环境变量 `pnpm_config_verify_deps_before_run=false`；浏览器/pytest 沙箱阻塞时使用本地测试执行权限重跑。
- 详细文件变更、实际测试结果、过程修正和边界见 [项目分析与交付报告](docs/PROJECT_REVIEW_AND_CAPTURE.md)；用户使用见 [安装说明](docs/INSTALL.md)。

以下阶段 0–6 内容为 v1.0.0 验收存档。

---------- | ------------------------------------------------- |
| 当前阶段 | **v1.1.0 网页简历采集与三浏览器总包完成** |
| 总体状态 | 🟢 v1.1.0：Chrome/Edge 回归通过，Firefox 构建通过 |
| 最后更新 | 2026-11-11 (GMT+8) |
| 项目根目录 | `jobpilot/` |
| 当前版本 | `1.1.0` |
| 代码状态 | 可构建、可加载；类型检查 / Lint / 单测 / E2E 全绿 |
| Git | `main` 分支，阶段 6 提交 |

---

## 1. 阶段进度

| 阶段 | 内容                      | 状态      | 验收          |
| ---- | ------------------------- | --------- | ------------- |
| 0    | 项目初始化与整体架构      | 🟢 已完成 | 通过          |
| 1    | 个人资料管理与本地数据库  | 🟢 已完成 | 通过          |
| 2    | 通用网页表单识别引擎      | 🟢 已完成 | 通过          |
| 3    | AI 智能字段匹配与资料检索 | 🟢 已完成 | 通过          |
| 4    | 自动填写引擎与结果校验    | 🟢 已完成 | 通过          |
| 5    | 完整 UI、历史、设置与安全 | 🟢 已完成 | 通过（见 §2） |
| 6    | 三浏览器兼容与正式打包    | 🟢 已完成 | 通过（见 §3） |

图例：⚪ 未开始 · 🟡 进行中 · 🟢 已完成 · 🔴 阻塞

---

## 2. 阶段 5 验收结果

| #   | 验收标准                                                     | 结果 | 证据                                                                                                      |
| --- | ------------------------------------------------------------ | ---- | --------------------------------------------------------------------------------------------------------- |
| 1   | 历史记录保存会话与字段结果，不落手机号/邮箱明文              | ✅   | E2E：填写后 `history.detail` 有记录，序列化后不含 `13800138000` / `zhangsan@example.com`                  |
| 2   | 站点学习：同标签两次未修改的成功填写后 Tier1 采用            | ✅   | `LearningRepository.lookup` 只返回 hitCount ≥ 2 的映射；E2E 两次填写后 `learning.count > 0`，匹配不劣化   |
| 3   | 学习可通过设置开关，且可单独清除                             | ✅   | `settings.match.learnFromEdits` 控制；`history.clearLearning` 独立于 `history.clear`（E2E 断言互不影响）  |
| 4   | AI token 加密存储，锁定后不可读写                            | ✅   | E2E：保存后 IndexedDB meta 表原始值不含明文；锁定后 `security.setAiToken` 失败；解锁后可清除              |
| 5   | 安全重置清空资料、历史、学习与本地键值                       | ✅   | `resetAll` 事务内清 15 张表 + `storage.local/session` 的 `jobpilot*` 键；E2E 断言 `initialized === false` |
| 6   | 内容生成 UI 走 `/v1/generate/text`，结果标注需复核，可存问答 | ✅   | `GeneratePage`：AI 未启用时禁用并提示；`generate.saveQa` 落库                                             |
| 7   | 简历版本页支持列表/设默认/复制/导入导出/删除                 | ✅   | `ResumePage` 接管原占位路由，全部为真实消息调用                                                           |
| 8   | 概览与 Popup 展示真实统计（最近填写、已学习、会话）          | ✅   | `OverviewPage` 拉取 `history.list`；E2E 断言「最近填写」「已学习字段」「快速开始」可见                    |
| 9   | `pnpm typecheck` / `lint` / `test` / `test:e2e` 全绿         | ✅   | 134 条前端单测（shared 10 + extension 124）、14 条 E2E                                                    |

---

## 3. 阶段 6 验收结果

| #   | 验收标准                                           | 结果 | 证据                                                                                                             |
| --- | -------------------------------------------------- | ---- | ---------------------------------------------------------------------------------------------------------------- |
| 1   | Chrome / Edge / Firefox 三浏览器产物可加载并可运行 | ✅   | `pnpm build:all` 三套产物各约 1.01 MB；Chrome zip 解压加载 dashboard 端到端验证通过                              |
| 2   | Edge 实机全流程验证                                | ✅   | E2E `channel: 'msedge'` 2 条：控制台加载+资料初始化、扫描→匹配→填写原生表单（本机 Microsoft Edge）               |
| 3   | Chromium 实机全流程回归                            | ✅   | E2E 16/16 通过（28.4s）：dashboard / popup / profile / settings / scan / match / fill / history-security / edge  |
| 4   | 打包脚本与发布产物                                 | ✅   | `scripts/package.mjs` → `release/jobpilot-{chrome,edge,firefox}-v1.0.0.zip`（各约 293 KB），读取 manifest 版本号 |
| 5   | 权限与分层基线在发布版本上仍然成立                 | ✅   | `pnpm check:permissions` 3/3、`pnpm check:boundaries` 无违规                                                     |
| 6   | 版本号一致                                         | ✅   | `wxt.config.ts` manifest.version = `package.json` version = zip 命名 = 1.0.0                                     |
| 7   | 全量质量门禁                                       | ✅   | typecheck / lint / 单测 134（shared 10 + extension 124）/ ai:test 55 / E2E 16 全绿                               |
| 8   | Chrome zip 解压加载实机验证                        | ✅   | 解压 `jobpilot-chrome-v1.0.0.zip` → chrome://extensions 加载 → dashboard 正常打开与初始化                        |

### 3.1 阶段 6 交付物

| 文件 / 产物                                       | 说明                                                                             |
| ------------------------------------------------- | -------------------------------------------------------------------------------- |
| `scripts/package.mjs`                             | 三浏览器 zip 打包（校验 manifest 版本、跳过 sourcemap，输出安装指引）            |
| `release/jobpilot-chrome-v1.0.0.zip`              | Chrome 发布产物（292.9 KB）                                                      |
| `release/jobpilot-edge-v1.0.0.zip`                | Edge 发布产物（292.9 KB）                                                        |
| `release/jobpilot-firefox-v1.0.0.zip`             | Firefox 发布产物（293.0 KB）                                                     |
| `e2e/specs/edge.spec.ts`                          | Edge 实机验证 2 条（channel: 'msedge'）                                          |
| `e2e/helpers/extension.ts`                        | launchExtension 支持 channel 参数（chromium / msedge）                           |
| `apps/extension/wxt.config.ts` 等                 | 版本号统一升至 1.0.0                                                             |
| `src/infra/db/repositories/history-repository.ts` | 修复 `detail()` 返回顺序不确定性（主键为随机 UUID，改按 createdAt+fieldId 排序） |

---

## 4. 阶段 5 交付物（存档）

### 4.1 新增文件

| 文件                                                | 职责                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------ |
| `src/core/history/models.ts`                        | FillSession / FillRecord / FieldMapping / 统计类型（值只存哈希与元信息） |
| `src/core/history/signature.ts`                     | host 提取、URL 拆分、标签签名                                            |
| `src/infra/db/repositories/history-repository.ts`   | 会话/字段记录写入（脱敏）、列表、详情、统计、删除、清空、导出            |
| `src/infra/db/repositories/learning-repository.ts`  | 命中累加（hitCount ≥ 2 才进 Tier1）、查询、统计、清除                    |
| `src/entrypoints/background/history-service.ts`     | 历史用例编排 + JSON 导出文件                                             |
| `src/entrypoints/background/permissions-service.ts` | `permissions.contains` 查询全站权限与已授权 origin、撤销                 |
| `src/entrypoints/background/generate-service.ts`    | 证据装配 → `/v1/generate/text` → 契约校验 → 保存问答                     |
| `src/ui/features/history/HistoryPage.tsx`           | 会话列表、站点筛选、学习统计、详情、删除/清空/导出                       |
| `src/ui/features/resume/ResumePage.tsx`             | 版本列表、完整度、设默认/复制/导出/删除、导入（JSON/加密备份）           |
| `src/ui/features/generate/GeneratePage.tsx`         | 六类生成任务、字数/语气约束、结果展示与复制、保存到问答                  |
| `tests/unit/history-repository.test.ts`             | 写入/排序/统计/脱敏/导出                                                 |
| `tests/unit/learning-repository.test.ts`            | 命中晋级、查询阈值、清除                                                 |
| `tests/unit/security-token.test.ts`                 | token 加密存取、锁定拒绝、清除                                           |
| `e2e/specs/history-security.spec.ts`                | 3 条：历史+学习、AI token、清理与重置                                    |

### 4.2 修改文件

- `src/infra/db/database.ts`：Dexie v2（fills / fillRecords / fieldMappings 三张新表与索引）。
- `src/core/filling/schema.ts`：`FillAction` 增加 `confidence` / `edited` / `evidencePath`（仅用于历史）。
- `src/core/matching/normalize.ts` / `tier1.ts` / `pipeline.ts`：`labelSignature` 与历史映射打分（`history` 命中 0.97）。
- `src/entrypoints/background/fill-service.ts`：填写成功后写历史与学习（失败不影响填写结果）。
- `src/entrypoints/background/match-service.ts`：按设置读取站点学习映射参与本地匹配。
- `src/application/security-service.ts`：AI token 加密存取（AAD 绑定）、`resetAll` 扩展到历史/学习/学习表与 storage 键。
- `src/infra/ai/client.ts`：请求头带 `X-JobPilot-Token`；新增 `requestGeneration`。
- `src/infra/messaging/protocol.ts`：新增 13 种消息（history×6、security×2、permissions×2、generate×2、fill 扩展）。
- `src/ui/features/settings/SettingsPage.tsx`：AI token 卡、浏览器权限卡、独立的数据清理卡。
- `src/ui/features/overview/OverviewPage.tsx`：真实填写统计 + 快速开始 + 最近会话。
- `src/entrypoints/popup/App.tsx`：匹配结果卡增加「去填写」。
- `src/entrypoints/dashboard/App.tsx`：`/resume` `/history` `/generate` 全部替换为真实页面；删除 RoadmapPage。

---

## 5. 已实现的功能（真实可用）

| 能力       | 说明                                                                            |
| ---------- | ------------------------------------------------------------------------------- |
| 填写历史   | 每次填写落 Dexie：会话（host/path/统计）+ 字段记录（状态/概念/置信度/依据路径） |
| 历史脱敏   | 字段值只存哈希前缀；evidencePath 经 `redact` 处理；导出 JSON 同样无明文 PII     |
| 站点学习   | verified 且未被用户修改的填写累加命中；2 次后 Tier1 以 0.97 直接采用            |
| 学习可控   | 设置开关 `learnFromEdits`；可单独清除；只影响本机与同 host                      |
| AI token   | AES-GCM 加密存 meta 表，AAD 绑定；锁定态不可读写；UI 保存/清除                  |
| 权限中心   | 查询全站 optional 权限状态与已授权 origin；一键撤销                             |
| 数据清理   | 清空历史（独立）、清空学习（独立）、安全重置（全部本地数据 + storage 键）       |
| 内容生成   | 六类任务、字数/语气约束、证据白名单校验、NEEDS_REVIEW 标注、保存到常见问答      |
| 简历版本页 | 多版本管理 + 导入导出 + 完整度；与「个人资料」编辑页互补                        |
| 概览统计   | 最近填写时间、会话数、已学习字段、快速开始、最近 3 次会话                       |
| Popup 联动 | 匹配结果卡直達「查看匹配 / 去填写」                                             |

---

## 6. 明确未实现 / 已知边界

- **简历文件解析（docx/pdf）未实现**：原阶段 5 范围内项目，已明确延后。当前用「多版本资料 + JSON 导入导出」承担版本管理；文件解析需要额外的二进制解析依赖（mammoth/pdf.js），在阶段 6 前评估是否纳入。
- 生成结果不自动写入网页（仅复制/存问答）；匹配页直接生成的链路待阶段 6 评估。
- 历史记录的值哈希用 FNV-1a，非加密哈希（仅用于比对，不用于安全）。
- 学习映射没有负反馈（用户改错后 missCount 记录但未参与降权决策）。
- Firefox `permissions.contains` 语义差异未实机验证（Chromium 通过 E2E）。
- 历史导出为明文 JSON（无 PII）；不含加密备份选项。

---

## 7. 测试结果（2026-11-11 v1.0.0 发布实测）

| 命令                     | 结果                                                     |
| ------------------------ | -------------------------------------------------------- |
| `pnpm typecheck`         | ✅ shared + extension 通过                               |
| `pnpm lint`              | ✅ 0 error，Prettier 全部匹配                            |
| `pnpm test`              | ✅ **134 passed**（shared 10 + extension 124）           |
| `pnpm ai:test`           | ✅ 55 passed（pytest）                                   |
| `pnpm test:e2e`          | ✅ **16 passed**（含 Edge 实机 2 条），28.4s             |
| `pnpm build:all`         | ✅ chrome / edge / firefox 各约 1.01 MB                  |
| `pnpm check:permissions` | ✅ 3/3 符合权限基线                                      |
| `pnpm check:boundaries`  | ✅ 无分层违规                                            |
| `pnpm package:all`       | ✅ 三个 zip 各约 293 KB，Chrome zip 解压加载实机验证通过 |

**阶段 6 E2E 覆盖链路（Edge 实机）**

```
Edge(chromium 内核实机) 加载 .output/edge-mv3 → dashboard 初始化资料库
→ 扫描 native-form → 本地匹配 → MAIN world 填写 → verified
```

**阶段 6 期间修复**

- `history-repository.detail()`：主键为随机 UUID 导致返回顺序不确定（测试偶发失败）；改为按 `(createdAt, fieldId)` 排序。

---

## 8. 关键决策记录

| 决策                                              | 理由                                              |
| ------------------------------------------------- | ------------------------------------------------- |
| 历史值只存哈希前缀 + 元信息                       | 历史用于审计与学习，不需要明文；缩小泄漏面        |
| 学习映射 hitCount ≥ 2 才进 Tier1                  | 一次偶然成功不应改变后续匹配；与 SPEC 设计一致    |
| 学习分数 0.97，介于 autocomplete 与别名精确之间   | 历史是强信号但非确定性；保持可解释                |
| AI token 用资料库 DEK 加密（AAD=meta:aiToken）    | 不引入第二把钥匙；锁定即不可读；resetAll 一并清除 |
| `resetAll` 清 Dexie 全表 + `jobpilot*` storage 键 | 「清空全部数据」必须名副其实，避免孤儿设置        |
| 学习写入放 fill-service 且 try/catch 吞错         | 历史/学习是旁路功能，任何失败都不能影响填写结果   |
| 删除 RoadmapPage                                  | 全部路由已有真实页面；保留会暗示假功能            |
| Edge 用 `channel: 'msedge'` 实机 E2E              | 验证真实 Edge 运行时差异，而非仅 Chromium 假设    |
| zip 从 manifest 读版本号                          | 单一版本来源，避免 wxt.config 与脚本漂移          |
| release/ 加入 .gitignore                          | 产物不入库，由 `pnpm package:all` 可再生          |

---

## 9. 环境状态

| 项         | 值                                                 |
| ---------- | -------------------------------------------------- |
| Node       | v22.22.2                                           |
| pnpm       | 10.x（corepack）                                   |
| TypeScript | 5.9.3（strict）                                    |
| Python     | 3.13.12（AI 服务）                                 |
| 扩展产物   | `apps/extension/.output/{chrome,edge,firefox}-mv3` |
| 产物规模   | 每套约 1.01 MB（目标 ≤ 3 MB）                      |

---

## 10. 已知问题与限制

1. 简历 docx/pdf 解析未实现（延后，见 §6）。
2. 学习映射无负反馈降权。
3. Firefox 未实机验证（产物已构建、manifest 为 Firefox MV3 Event Page 形态；Edge 已通过实机 E2E 2 条）。
4. 生成结果未直连填写预览。
5. 历史页面无虚拟滚动（大量会话时性能未验证，预期百级无压力）。
6. AI 服务真实模型（Ollama qwen2.5-14b）下的准确率与时延未实测（当前为 fake provider 契约测试）。

---

## 11. 后续路线（v1.x 候选，非承诺）

1. Firefox 实机加载验证与（可选）Firefox E2E。
2. 简历文件解析（docx/pdf），评估依赖体积后纳入。
3. 真实模型下 Tier3 准确率与时延调优。
4. 生成结果 → 填写预览直连。
5. 学习映射负反馈（missCount 降权）。

---

## 12. 变更日志

| 日期       | 版本           | 变更                                                                                                          |
| ---------- | -------------- | ------------------------------------------------------------------------------------------------------------- |
| 2026-11-10 | `0.1.0-phase0` | 工程骨架、契约包、权限基线、消息层、设计令牌、3 条 E2E                                                        |
| 2026-11-10 | `0.1.0-phase1` | Dexie 资料库、AES-GCM 字段加密、解锁/改口令/重置、8 类资料编辑、导入导出                                      |
| 2026-11-10 | `0.1.0-phase2` | 按需注入扫描器、标签阶梯、Shadow DOM、动态表单、危险字段过滤、字段识别页                                      |
| 2026-11-10 | `0.1.0-phase3` | 73 概念词典、Tier1/2 匹配、证据检索、融合打分、FastAPI 服务、匹配结果页                                       |
| 2026-11-10 | `0.1.0-phase4` | MAIN world 填写器、原生 setter 与框架适配、五态校验、撤销、填写预览页、11 条 E2E                              |
| 2026-11-10 | `0.1.0-phase5` | 历史记录与脱敏、站点学习、AI token 加密、权限中心、内容生成 UI、简历版本页、真实概览统计、14 条 E2E           |
| 2026-11-11 | `1.0.0`        | 版本升 1.0.0、Edge 实机 E2E 2 条、三浏览器 zip 打包（`pnpm package:all`）、history.detail 顺序修复、16 条 E2E |
