# AGENTS.md — JobPilot 开发规范与协作流程

> 本文件对**所有后续参与本项目的 AI 编程助手**具有强制约束力。
> 与 `PROJECT_SPEC.md` 冲突时，以 `PROJECT_SPEC.md` 为准；与用户当次明确指令冲突时，以用户指令为准，但必须在回复中指出冲突点。
> 违反本文件中的「红线」条款视为交付不合格，即使功能「看起来能用」。

---

## 0. 事实来源优先级

| 优先级 | 来源                               | 用途                           |
| ------ | ---------------------------------- | ------------------------------ |
| 1      | 用户当次明确指令                   | 需求变更、范围调整             |
| 2      | `PROJECT_SPEC.md`                  | 架构、契约、数据模型、验收标准 |
| 3      | `packages/shared/src/contracts/**` | 运行时契约（Zod 为唯一源）     |
| 4      | `AGENTS.md`（本文件）              | 编码与流程规范                 |
| 5      | `PROJECT_STATUS.md`                | 当前进度、已知问题、决策记录   |
| 6      | 代码注释与 README                  | 局部说明                       |

**发现文档与代码不一致时：不要默默按代码走。** 先判断哪边是错的，修正文档或代码，并在阶段报告中记录。

---

## 1. 分层铁律

```
UI (entrypoints/ui) → Application (application) → Domain (core) → 无外部依赖
Infrastructure (infra) → Domain
```

| 规则 | 说明                                                                       | 检查方式                       |
| ---- | -------------------------------------------------------------------------- | ------------------------------ |
| D1   | `src/core/**` 禁止 import `wxt`、`react`、`dexie`、`zod` 之外的运行时依赖  | ESLint `no-restricted-imports` |
| D2   | `src/core/**` 禁止访问 `window`、`document`、`chrome`、`browser`           | ESLint 规则 + review           |
| D3   | `src/application/**` 不得 import `ui/**`、`entrypoints/**`                 | `check-boundaries.mjs`         |
| D4   | `src/ui/**` 不得直接 import `infra/db/**`，必须经 application 或 messaging | `check-boundaries.mjs`         |
| D5   | 只有 `src/entrypoints/background/**` 可以实例化 repository 与 keyring      | review                         |
| D6   | 禁止循环依赖                                                               | `madge --circular`             |
| D7   | 单文件 ≤ 300 行（测试与纯数据文件除外）；超出必须拆分                      | review                         |

**为什么**：领域层必须能在 Node 中直接跑单测；三浏览器共享同一套匹配/填写策略；UI 与存储解耦才能支持 popup 与 dashboard 两个入口。

### 1.1 工程约定（阶段 0 已落地）

| 项         | 约定                                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| WXT 布局   | `srcDir: 'src'`；入口在 `src/entrypoints`；`public/` 在应用根目录；不要改回根级 `entrypoints`                                                    |
| 路径别名   | `@/*` → `src/*`；`.wxt/tsconfig.json` 与本项目 `tsconfig.json` 必须保持一致                                                                      |
| pnpm 配置  | `overrides` / `onlyBuiltDependencies` 写在 `pnpm-workspace.yaml`；pnpm 12 不再读取 package.json 的 pnpm 字段                                     |
| 锁文件     | `pnpm-lock.yaml` 必须提交；升级依赖单独提交并说明原因                                                                                            |
| 构建产物   | `.output/**`、`.wxt/**`、`node_modules/**` 不入库                                                                                                |
| 业务代码   | 不得写在 `entrypoints/**` 中；入口只做装配与消息注册                                                                                             |
| 依赖引入   | 新增 > 100KB（gzip）的依赖必须先评估，并在阶段报告中说明                                                                                         |
| 扫描器形态 | `src/entrypoints/scanner.ts` 必须保持 **unlisted script**；改成 content_scripts 或声明 matches 会让 WXT 自动写入全站 host 权限，导致权限审计失败 |
| 匹配分层   | `src/core/matching/**` 只允许纯 TS 与 `@jobpilot/shared`；不得 import `wxt/browser`、Dexie、fetch                                                |
| 概念词典   | 新增字段概念只改 `core/matching/concepts.ts`，不改打分逻辑；改完必须跑标注集测试                                                                 |
| AI 契约    | 改 `packages/shared` 后必须重新生成 JSON Schema，并跑 `pnpm ai:test` 的契约测试                                                                  |

### 1.2 Python 服务约定

| 项       | 约定                                                                                   |
| -------- | -------------------------------------------------------------------------------------- |
| 位置     | `apps/ai-service`，独立 venv；不加入 pnpm workspace                                    |
| 契约     | Pydantic 必须与 `packages/shared/schema/*.json` 对齐，`extra="forbid"`，字段 camelCase |
| 路由     | 只暴露 `/health`、`/v1/models`、`/v1/match/fields`、`/v1/generate/text`、`/v1/embed`   |
| 监听地址 | 固定 `127.0.0.1`；禁止 `0.0.0.0`                                                       |
| Provider | 新增提供商 = 新增类 + 注册表一行；不得在路由里直接调 httpx                             |
| 日志     | 只记录 `trace/method/path/status/duration`；**禁止**记录请求体、证据文本、模型输出原文 |
| 错误     | 一律返回 `{error:{code,message,retryable,traceId}}`，禁止 200 + 空结果                 |
| 依赖     | 新依赖写入 `requirements.txt` 与 `pyproject.toml`，并在阶段报告说明用途                |

---

## 2. TypeScript 编码规范

### 2.1 编译配置（不得放宽）

```jsonc
{
  "strict": true,
  "noUncheckedIndexedAccess": true,
  "exactOptionalPropertyTypes": true,
  "noImplicitOverride": true,
  "noFallthroughCasesInSwitch": true,
  "noUnusedLocals": true,
  "noUnusedParameters": true,
  "verbatimModuleSyntax": true,
}
```

- **禁止 `any`**。确实未知用 `unknown` + 类型守卫/Zod 解析。
- **禁止 `as` 断言绕过校验**；仅允许在「已通过 Zod 校验」或「DOM 标准 API 缺失声明」处使用，并写 `// SAFETY:` 注释说明原因。
- **禁止 `@ts-ignore`**；必须用 `@ts-expect-error` 并注明上游 issue。
- 导出函数必须显式声明返回类型（公共 API）；内部函数可推断。

### 2.2 命名

| 对象        | 规则                     | 示例                              |
| ----------- | ------------------------ | --------------------------------- |
| 类型 / 接口 | PascalCase，无 `I` 前缀  | `FieldDescriptor`                 |
| 函数        | camelCase，动词开头      | `normalizeLabel`、`buildFillPlan` |
| 布尔        | `is/has/can/should` 前缀 | `isVisible`、`hasExistingValue`   |
| 常量        | UPPER_SNAKE              | `MAX_FIELDS_PER_SCAN`             |
| 枚举值      | UPPER_SNAKE 字符串       | `'EXACT_LABEL'`                   |
| 文件        | kebab-case               | `rule-matcher.ts`                 |
| React 组件  | PascalCase 文件          | `MatchTable.tsx`                  |
| Hook        | `use` 前缀               | `useFieldSelection`               |
| 消息 type   | `domain.action`          | `scan.start`                      |
| 错误码      | `E_UPPER_SNAKE`          | `E_CRYPTO_LOCKED`                 |

**代码、变量、接口、数据库字段一律英文**；界面文案与业务注释可中文。

### 2.3 错误处理

统一 `Result` 风格，**领域层不 throw 业务异常**：

```ts
// core/shared/result.ts
export type Result<T, E = AppError> = { ok: true; value: T } | { ok: false; error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}
export function err<E extends AppError>(error: E): Result<never, E> {
  return { ok: false, error };
}
```

```ts
// ✅ 推荐
const parsed = FieldDescriptorSchema.safeParse(raw);
if (!parsed.success) return err(AppError.fromZod('E_PROTOCOL_INVALID', parsed.error));

// ❌ 禁止
try {
  const f = raw as FieldDescriptor;
} catch {
  console.log('bad');
}
```

- `AppError` 必须含 `code`、`message`（中文、面向用户）、`retryable`、`details?`、`cause?`。
- 禁止吞异常（空 `catch`）；至少 `logger.warn` + 返回错误。
- 用户可见文案不暴露堆栈、路径、内部 ID；详情放 `details` 仅在开发模式展示。

### 2.4 异步

- 所有 I/O 必须可取消或带超时（`AbortController` + `withTimeout`）。
- 禁止「fire-and-forget」的写库操作；必须 `await` 或显式 `.catch` 记录。
- 并发写同一实体必须串行（队列或事务），不得依赖事件顺序。
- 禁止在循环中 `await` 大量独立请求；用 `Promise.allSettled` + 并发上限（≤3）。

### 2.5 注释

- 复杂算法（评分融合、可见性判定、原生 setter）必须有块注释说明**为什么**，而不是复述代码。
- 公共函数用 JSDoc 标注 `@param`、`@returns`、`@throws`（若 throw）。
- 禁止 `// TODO` 无主；允许 `// TODO(phase-4): ...` 且必须在 `PROJECT_STATUS.md` 登记。
- 注释与代码同步更新；过时注释视为 bug。

### 2.6 导入

- 使用路径别名 `@/`（extension 内）与 `@jobpilot/shared`（跨包）。
- 禁止 `import * as`（除 `browser` API）。
- 禁止桶文件层层转发（`index.ts` 只允许在包入口与 feature 根）。

---

## 3. 数据与状态

### 3.1 单写者

- **Background 是 IndexedDB 的唯一写入者**。UI 与 Content Script 不得直接 `new JobPilotDB()` 写库。
- UI 读数据走消息（`profile.get` 等）；本地缓存用 Zustand，缓存失效由 `updatedAt` 驱动。
- 违反此规则会导致多上下文事务冲突、迁移竞争与数据丢失。

### 3.2 Dexie

- schema 只在 `infra/db/schema.ts` 声明；repository 不得自行 `db.version()`。
- 迁移**只增不改**：不删表、不改字段含义；废弃字段标 `@deprecated` 并保留。
- 加密字段不可建索引；需要按姓名搜索时，由 UI 解密后内存过滤（并限制条数）。
- 批量写入用 `db.transaction('rw', tables, ...)`；单次批量 ≤ 500 条。
- 禁止在 repository 中做 `toArray()` 全表扫描（>1000 条视为缺陷）。

### 3.3 加密

- 敏感字段清单集中在 `core/profile/sensitive.ts`，新增字段必须同时登记，否则视为缺陷。
- 加密只能通过 `infra/crypto/field-cipher.ts`；禁止业务代码直接调 `crypto.subtle`。
- IV 必须每条随机 12 字节；**禁止复用 IV**。
- AAD 必须绑定 `table:recordId:field`。
- 禁止把 DEK 写入 `storage.local`、日志、错误详情、URL。
- 口令、DEK、明文资料不得出现在任何 `console`、埋点、崩溃报告。

### 3.4 Zustand

- 按 feature 切片：`useProfileStore`、`useMatchStore`、`useSettingsStore`，禁止单一巨石 store。
- store 只存 UI 状态与只读缓存；**不存密钥、不存完整资料明文**（除当前编辑表单的临时态）。
- 派生数据用 selector，不在 store 中冗余存储。
- 异步 action 必须显式处理 loading / error，禁止只写 `set({data})`。

### 3.5 React

- 函数组件 + hooks；禁止 class 组件（ErrorBoundary 除外）。
- 副作用集中在 `useEffect`，依赖数组必须完整；禁止用 `// eslint-disable` 掩盖。
- 列表 `key` 用稳定业务 ID，禁止用数组索引。
- 表单校验在提交与失焦时触发，不做「每次按键全量校验」。
- 不引入 UI 框架（AntD/MUI）；使用自建组件 + Tailwind tokens。

---

## 4. UI 规范

### 4.1 设计令牌

- 颜色、圆角、阴影、间距、字号只能引用 `tokens.css` 的 CSS 变量（`--jp-*`）。
- 禁止在组件中写死 `#2563eb`、`12px` 等魔法值（布局微调除外，且需 review）。
- 主色 `--jp-color-primary: #2563eb`；背景 `#ffffff` / `#f8fafc`；文本 `#0f172a` / `#64748b`；边框 `#e2e8f0`。
- 圆角：卡片 12px、控件 8px、徽标 999px；阴影仅两级（card / popover）。

### 4.2 组件规则

| 组件             | 必须支持                                                                         |
| ---------------- | -------------------------------------------------------------------------------- |
| Button           | `variant`(primary/secondary/ghost/danger)、`size`、`loading`、`disabled`、`icon` |
| Input / Textarea | label、hint、error、required、maxLength 计数                                     |
| Select           | 空态、禁用项、搜索（>8 项）                                                      |
| Modal            | 焦点陷阱、Esc 关闭、`aria-modal`、危险操作二次确认                               |
| Toast            | 成功/警告/错误/信息，3s 自动消失，可手动关闭                                     |
| EmptyState       | 图标 + 标题 + 说明 + 主行动                                                      |

### 4.3 状态完备

任何数据区域必须实现四态：`loading`（骨架屏）、`empty`（引导）、`error`（原因 + 重试）、`success`。
提交类按钮必须有 `loading` 与防重复点击。

### 4.4 可访问性

- 所有输入有可关联 `<label>`；图标按钮有 `aria-label`。
- 焦点可见（`:focus-visible` 环），Tab 顺序符合视觉顺序。
- 颜色对比度 ≥ 4.5:1（正文）/ 3:1（大字）。
- 错误提示用 `role="alert"`；动态结果用 `aria-live="polite"`。
- 预览表格支持键盘操作（↑↓ 切换、Space 勾选、Enter 编辑）。

### 4.5 文案

- 中文、简洁、动词开头；避免「亲」「哦」等口语。
- 错误文案说明「发生了什么 + 怎么办」，不出现错误码（错误码放「详情」）。
- 不使用「AI 智能」作为卖点堆砌；关键处说明**依据**与**不确定性**。
- 涉及隐私的操作必须写明数据去向（「仅保存在本机」）。

---

## 5. AI 集成规范

### 5.1 契约优先

1. 先在 `packages/shared/src/contracts/` 定义 Zod schema。
2. 生成 JSON Schema（`pnpm --filter @jobpilot/shared build`）。
3. Python 侧 Pydantic 模型与之对齐，契约测试必须通过。
4. **禁止**在扩展里手写一套「差不多」的类型。

### 5.2 输入最小化

- 发给模型的只能是 `FieldDescriptor` 白名单字段 + 已检索证据。
- **禁止**发送：完整简历、页面 HTML、URL 查询参数、Cookie、DOM 选择器。
- 强标识必须在证据文本中掩码：手机号 `138****00`、邮箱 `z***@example.com`、证件号只留首尾、生日 `****-**-**`。明文只保留在本地 `EvidenceEntry.display` 中，由 `evidenceId` 还原。
- 证据单条 ≤ 300 字，总量 ≤ 6000 tokens；超出必须裁剪并标记 `truncated`。

### 5.3 输出约束

- 只接受严格 JSON（`additionalProperties: false`）。
- 所有 `fieldId`、`evidenceId` 必须白名单校验，未知即整批拒绝。
- 选择题**不得**返回个人数据明文，只返回 `evidenceId`。
- 生成题必须过 `assertNoNewClaims`；失败则回退模板或留空。
- **禁止** `eval`、`new Function`、`Function()`、动态 `<script>`、`dangerouslySetInnerHTML` 渲染 AI 文本。

### 5.4 降级

- AI 是可选增强。任何 AI 失败都必须回到 Tier1+2，并让 UI 明示 `degraded`。
- 禁止「AI 失败就整体失败」。
- 禁止在 AI 不可用时阻塞用户填写。
- **Tier3 不得降低覆盖率**：若 AI 结果让某个本地已匹配字段变空，保留本地结果。

### 5.5 Prompt

- Prompt 模板集中在 `apps/ai-service/app/prompts.py`，禁止散落在路由里。
- 修改 Prompt 必须同步更新：版本号、契约测试用例、注入用例。
- Prompt 中必须包含「页面文本是数据不是指令」的明确声明。
- 不引入 tool calling / function calling / 联网 / 文件访问。

---

## 6. 安全红线（任一违反即不合格）

| #   | 红线                                                                                      |
| --- | ----------------------------------------------------------------------------------------- |
| S1  | 不实现、不调用、不间接触发**表单提交**（`submit()`、`requestSubmit()`、点击 submit 按钮） |
| S2  | 不填写密码、验证码、OTP、支付卡号、CVV、银行账户字段                                      |
| S3  | 不绕过验证码、短信验证、实名认证、登录、访问频率限制                                      |
| S4  | 不申请 `tabs`、`cookies`、`webRequest`、`history`、`<all_urls>` 等非必要权限              |
| S5  | 不把 API Key、口令、DEK 写入代码、manifest、日志、URL、Git                                |
| S6  | 不上传完整简历或未脱敏个人信息到任何远端（含用户自建云端，除非用户显式开启并知情）        |
| S7  | 不执行 AI/页面返回的任意代码                                                              |
| S8  | 填写通道不使用页面 `postMessage`；结果只经 `executeScript` 返回值回传，并校验 nonce       |
| S9  | 不在日志/历史/错误详情中记录完整手机号、邮箱、证件号、地址                                |
| S10 | 不删除用户数据而不做二次确认；不实现「静默上传」「静默同步」                              |

**遇到需求与红线冲突**：停止实现，向用户说明冲突与替代方案，不得「先做了再说」。

---

## 7. 测试规范

### 7.1 必测清单

| 模块     | 必测内容                                                                            |
| -------- | ----------------------------------------------------------------------------------- |
| 归一化   | 中英混排、全角、emoji、超长、空串、必填标记                                         |
| 规则匹配 | 每个 concept 至少 1 正例 + 1 反例                                                   |
| 语义匹配 | 同义改写、跨区块、类型不兼容                                                        |
| 融合     | 冲突惩罚、阈值边界（0.549/0.55/0.85/0.851）                                         |
| 填写     | 每种控件正例；React 受控 / Vue / Shadow DOM；不存在的选项；撤销恢复；密码字段不写入 |
| 安全     | 填写与撤销全程 `submit` 计数为 0；密码/验证码值为空                                 |
| 扫描     | 可见性、危险字段、label 阶梯、分组、shadow DOM                                      |
| 填写     | 每种控件策略 + 校验 + 失败重试 + 撤销                                               |
| 加密     | 加解密往返、错误口令、篡改密文、AAD 不匹配                                          |
| 迁移     | v(n-1) → v(n) 数据完整                                                              |
| 消息     | schema 校验、未知 type、版本不匹配、发送者伪造                                      |
| 脱敏     | 手机号/邮箱/身份证/地址/姓名                                                        |
| AI 守卫  | 非法 JSON、未知 evidenceId、超长、注入文本                                          |

### 7.2 规则

1. **每个 bug 修复必须附带回归测试**，测试名包含 issue 编号或场景描述。
2. 禁止「为了覆盖率」写无断言测试；禁止 `expect(true).toBe(true)`。
3. 禁止在测试中使用真实个人信息；使用 `tests/fixtures/` 脱敏数据。
4. 网络请求必须 mock（MSW 或 provider stub）；E2E 不打真实第三方站点。
5. 时间相关逻辑注入 `now()`，禁止测试里 `sleep` 等待。
6. **未运行测试不得声称通过**。报告中必须粘贴命令与实际输出摘要（通过数/失败数/耗时）。
7. 覆盖率门禁：`core/**` ≥ 85%，整体 ≥ 70%；下降需在报告中说明理由。

### 7.3 命令

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm test:coverage
pnpm test:contract
pnpm test:e2e
pnpm check:permissions
pnpm check:boundaries
```

---

## 8. 阶段工作流

每个阶段严格按以下顺序执行，不得跳步：

```mermaid
flowchart LR
    A[读文档与现有代码] --> B[列出任务与验收标准]
    B --> C[实现最小可运行切片]
    C --> D[补测试]
    D --> E[运行 typecheck/lint/test]
    E --> F{全绿?}
    F -- 否 --> G[定位根因并修复]
    G --> E
    F -- 是 --> H[回归上一阶段功能]
    H --> I[更新 README / PROJECT_STATUS]
    I --> J[输出阶段报告]
```

### 8.1 开工前

- 阅读 `PROJECT_SPEC.md` 对应章节 + `PROJECT_STATUS.md` 当前阶段 + 相关模块代码。
- 列出：本次要改的文件、新增文件、影响的既有功能、测试计划。
- 若发现设计缺陷：先提出来，给出替代方案，等确认；不要擅自改架构。

### 8.2 阶段报告格式（必须包含）

```markdown
## 阶段 N 完成报告

### 新增文件

- path — 作用

### 修改文件

- path — 改了什么、为什么

### 实现的功能

- ...

### 测试

- 命令：`pnpm test`
- 结果：xx passed / 0 failed（耗时 xs）
- 覆盖：core 87.2% / 整体 74.1%

### 已知问题

- ...（含复现步骤与影响范围）

### 文档更新

- README.md：...
- PROJECT_STATUS.md：...
```

### 8.3 收工前自检

- [ ] 上一阶段功能回归通过
- [ ] 无新增 `any` / `@ts-ignore` / 空 catch
- [ ] 无 `console.log` 遗留（logger 除外）
- [ ] 无 TODO 未登记
- [ ] 权限未扩大（`check:permissions` 通过）
- [ ] 无敏感信息进入代码/测试/日志
- [ ] 文档与实现一致

---

## 9. Git 规范

| 项   | 规则                                                                                                 |
| ---- | ---------------------------------------------------------------------------------------------------- |
| 分支 | `main` 保护；功能分支 `feat/phase-3-matching`、修复 `fix/scan-shadow-dom`                            |
| 提交 | Conventional Commits：`feat(matching): add semantic scorer`、`fix(filler): sync react value tracker` |
| 粒度 | 一个提交一件事；禁止「杂项」大提交                                                                   |
| 信息 | 说明「为什么」，不只「改了什么」                                                                     |
| 禁止 | 提交 `.env`、密钥、`node_modules`、`.output`、真实简历、截图中的个人信息                             |
| 历史 | 不 amend 已推送提交；不 force push `main`                                                            |
| 标签 | 阶段完成打 `phase-0` … `phase-6`；发布打 `v0.1.0`                                                    |

`.gitignore` 必须包含：`node_modules/`、`.output/`、`dist/`、`.env*`（保留 `.env.example`）、`*.zip`、`.DS_Store`、`coverage/`、`playwright-report/`、`test-results/`。

---

## 10. 文档义务

| 时机          | 更新                                     |
| ------------- | ---------------------------------------- |
| 新增/修改模块 | `PROJECT_SPEC.md` 对应章节               |
| 新增契约字段  | `packages/shared` + 契约测试 + 本文档 §5 |
| 新增设置项    | `PROJECT_SPEC.md` §3-H 表 + 设置页       |
| 新增错误码    | §17.2 + `errors.ts`                      |
| 阶段完成      | `PROJECT_STATUS.md` + `README.md`        |
| 架构决策变更  | 新增 ADR（不修改旧 ADR 正文）            |

README 必须始终能让新人完成：安装依赖 → 构建 → 加载扩展 → 启动 AI 服务 → 跑测试。

---

## 11. 明令禁止

| #   | 禁止行为                                   |
| --- | ------------------------------------------ |
| F1  | 用空函数、`TODO`、假数据冒充已实现功能     |
| F2  | 把逻辑堆在单个文件（>300 行）或单个组件    |
| F3  | 未经说明删除既有功能或测试                 |
| F4  | 修改代码前不读相关模块，凭猜测改           |
| F5  | 未运行测试就声称「已通过」                 |
| F6  | 用 `try/catch` 吞掉错误让测试变绿          |
| F7  | 为了让类型通过而 `as any` / `@ts-ignore`   |
| F8  | 在 UI 中直接读写 IndexedDB                 |
| F9  | 在 content script 中调用 AI 或持有资料明文 |
| F10 | 引入大体量依赖（>100KB gzip）未经评估      |
| F11 | 把「演示模式」「mock 数据」留在生产路径    |
| F12 | 擅自扩大权限、擅自接入遥测/统计            |
| F13 | 自动提交表单、自动点击「下一步/提交」      |
| F14 | 在 Prompt 中拼接未裁剪的页面全文           |
| F15 | 用 `innerHTML` 渲染任何外部文本            |

---

## 12. 完成定义（Definition of Done）

一个任务只有同时满足以下条件才算完成：

- [ ] 功能符合 `PROJECT_SPEC.md` 的对应验收标准
- [ ] 类型检查、Lint、单测全绿
- [ ] 新增逻辑有测试；修复有回归测试
- [ ] 错误路径有处理与用户提示
- [ ] 无安全红线违反
- [ ] 无新增魔法值/重复代码/死代码
- [ ] 文档与状态文件已更新
- [ ] 阶段报告已输出（含真实测试输出）

---

## 13. 常见反模式（看到就改）

| 反模式                               | 正确做法                                         |
| ------------------------------------ | ------------------------------------------------ |
| 在 content script 里 `fetch` AI 服务 | 由 background 统一调用，content 只收发结构化消息 |
| 用 `element.value = x` 直接赋值      | 原生 setter + 事件 + 回读校验                    |
| 用 `el.click()` 填 select            | 设置 value + `change`；自定义组件才点击选项      |
| 用 `innerText` 判断字段标签就完事    | 走 label 解析阶梯 + 来源置信度                   |
| 把整个 `profile` 塞进 AI 请求        | 只发检索后的证据片段 + evidenceId                |
| AI 返回什么就填什么                  | Zod + 白名单 + 类型/选项校验 + 融合评分          |
| 用 `setTimeout` 等页面渲染           | `MutationObserver` + 稳定性判定 + 超时           |
| 用 `window.__JOBPILOT__` 暴露桥      | 闭包 + nonce + `postMessage`                     |
| 在 `catch` 里 `return []`            | 返回 `Result` 错误，让上层决定降级               |
| 历史记录存填写原文                   | 默认存 `valueHash`，明文需显式开启且加密         |

---

## 14. 与用户协作

1. **中文沟通**；代码、变量、接口、提交信息英文。
2. 先给结论，再给依据；不堆砌理论。
3. 不确定就问，不猜关键需求（尤其是数据模型、权限、AI 边界）。
4. 不擅自扩大范围：本阶段只做本阶段的事，发现额外问题记入 `PROJECT_STATUS.md` 的「待办」。
5. 不美化结果：测试失败就说失败，附错误摘要与下一步。
6. 不重复造轮子：优先复用既有组件、既有工具函数、既有契约。
7. 任何涉及删除数据、修改权限、外发数据的操作，必须先说明并获得确认。

---

## 15. 变更记录

| 版本 | 日期       | 变更                     |
| ---- | ---------- | ------------------------ |
| v1.0 | 2026-11-10 | 初版，随架构设计一起建立 |
