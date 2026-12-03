# 开发环境说明

> 本文件记录本机实测环境、工具链准备步骤与常见问题。
> 每次更换机器或升级工具后更新此文件。

---

## 1. 本机实测（2026-11-10）

| 工具               | 实测版本         | 要求             | 状态                      |
| ------------------ | ---------------- | ---------------- | ------------------------- |
| Windows            | win32            | 10/11            | ✅                        |
| Node.js            | v22.22.2         | ≥ 20.11          | ✅                        |
| pnpm               | 12.18.0          | ≥ 9              | ✅（corepack 启用）       |
| Python             | 3.13.12          | 3.11 – 3.13      | ✅（AI 服务已落地）       |
| Git                | 2.55.0.windows.3 | ≥ 2.40           | ✅                        |
| Chromium（测试）   | Playwright 1254  | 最新稳定版       | ✅ 已安装                 |
| Chrome             | 待确认           | 最新稳定版       | ⏳ 产物已构建，待实机加载 |
| Edge               | 待确认           | 最新稳定版       | ⏳ 产物已构建，待实机加载 |
| Firefox            | 待确认           | ≥ 128（MV3）     | ⏳ 产物已构建，待实机加载 |
| Ollama / LM Studio | 未安装           | 任一，供 AI 联调 | ⚠️ 未安装，AI 侧用 fake   |

---

## 2. pnpm

```bash
corepack enable pnpm
pnpm -v
```

若 `corepack` 不存在（Node 安装不完整），改用 `npm install -g pnpm`。

> 不要混用 npm / yarn 安装依赖，锁文件只保留 `pnpm-lock.yaml`，并提交到版本库。

### pnpm 12 的两个必要配置

`pnpm-workspace.yaml` 中已包含：

```yaml
overrides:
  '@vitejs/plugin-react': '^5.2.0'

onlyBuiltDependencies:
  - esbuild
```

- `@vitejs/plugin-react@6` 要求 Vite 8，而当前使用 Vite 7.3.8；固定 5.2.0 以兼容。
- pnpm 12 默认拦截依赖的构建脚本，`esbuild` 必须显式允许，否则安装会以 `ERR_PNPM_IGNORED_BUILDS` 失败。

---

## 3. Node 依赖（阶段 0 已锁定）

```bash
# 在 jobpilot/ 根目录
pnpm install
```

| 包                      | 版本   | 用途                   |
| ----------------------- | ------ | ---------------------- |
| `wxt`                   | 0.21.5 | 扩展框架与多浏览器构建 |
| `@wxt-dev/module-react` | 1.2.2  | React 集成             |
| `react` / `react-dom`   | 19.3.1 | UI                     |
| `react-router-dom`      | 7.18.5 | 控制台路由（Hash）     |
| `tailwindcss`           | 4.3.5  | 样式                   |
| `@tailwindcss/vite`     | 4.3.5  | Tailwind Vite 插件     |
| `zustand`               | 5.1.0  | 状态                   |
| `zod`                   | 4.6.7  | 运行时校验 / 契约      |
| `vitest`                | 3.2.7  | 单元与集成测试         |
| `@playwright/test`      | 1.65.0 | E2E                    |
| `typescript`            | 5.9.3  | 类型检查               |
| `dexie`                 | 4.4.7  | IndexedDB 数据层       |
| `happy-dom`             | 20.x   | 扫描器 DOM 单测        |
| `fake-indexeddb`        | 6.x    | 数据层单测             |

> AI 服务依赖独立维护在 `apps/ai-service/requirements.txt`，不进入 Node workspace。

---

## 4. Python 环境（AI 服务）

```bash
cd apps/ai-service
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt

copy .env.example .env             # 按需修改 provider / base_url / model
cd ../..
pnpm ai:dev                        # 等价于 uvicorn app.main:app --port 8765 --reload
```

验证：

```bash
curl http://127.0.0.1:8765/health
pnpm ai:test                       # 55 条 pytest
```

无模型时可用确定性替身跑通链路：

```bash
JOBPILOT_PROVIDER=fake pnpm ai:dev
```

### 本地模型（二选一）

**Ollama**

```bash
ollama pull qwen2.5:14b-instruct
ollama serve            # 默认 127.0.0.1:11434
```

`.env`：

```dotenv
JOBPILOT_PROVIDER=openai_compatible
JOBPILOT_BASE_URL=http://127.0.0.1:11434/v1
JOBPILOT_API_KEY=ollama
JOBPILOT_MODEL=qwen2.5:14b-instruct
```

**LM Studio**：Local Server → Start（默认 1234 端口），`JOBPILOT_BASE_URL=http://127.0.0.1:1234/v1`，`JOBPILOT_API_KEY=lm-studio`。

> 显存建议 ≥ 12GB（14B 4-bit）。低于 8GB 建议 7B 模型，并接受匹配质量下降。

---

## 5. 浏览器准备

| 浏览器  | 加载方式                                                                        | 产物目录                             |
| ------- | ------------------------------------------------------------------------------- | ------------------------------------ |
| Chrome  | `chrome://extensions` → 开发者模式 → 加载已解压                                 | `apps/extension/.output/chrome-mv3`  |
| Edge    | `edge://extensions` → 开发人员模式 → 加载解压缩                                 | `apps/extension/.output/edge-mv3`    |
| Firefox | `about:debugging#/runtime/this-firefox` → 临时载入附加组件 → 选 `manifest.json` | `apps/extension/.output/firefox-mv3` |

Firefox 临时加载在浏览器重启后失效，正式验证需 `web-ext run` 或签名包。
Chromium 自动化测试使用 Playwright 的完整 Chromium（`channel: 'chromium'`），headless shell 不支持扩展。

---

## 6. 常用命令

| 命令                              | 作用                                  |
| --------------------------------- | ------------------------------------- |
| `pnpm dev`                        | WXT 开发模式（Chrome，HMR）           |
| `pnpm dev:firefox`                | WXT 开发模式（Firefox）               |
| `pnpm build:all`                  | 构建 Chrome / Edge / Firefox 三套产物 |
| `pnpm typecheck`                  | 全 workspace `tsc --noEmit`           |
| `pnpm lint`                       | ESLint + Prettier 检查                |
| `pnpm format`                     | 写入 Prettier 格式                    |
| `pnpm test`                       | Vitest 单元 + 集成                    |
| `pnpm test:coverage`              | 覆盖率报告                            |
| `pnpm test:e2e`                   | Playwright（Chromium + 扩展）         |
| `pnpm check:permissions`          | manifest 权限审计（缺产物会直接失败） |
| `pnpm check:boundaries`           | 分层依赖检查                          |
| `node scripts/generate-icons.mjs` | 重新生成扩展 PNG 图标                 |
| `pnpm ai:dev`                     | 启动本地 AI 服务（127.0.0.1:8765）    |
| `pnpm ai:test`                    | AI 服务 pytest                        |

当前基线：134 条前端单测 + 55 条 AI 测试、14 条 E2E、三套产物各约 1.01 MB。

---

## 7. 工程约定

| 项       | 约定                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------- |
| WXT 布局 | `srcDir: 'src'`；入口在 `src/entrypoints`；`public/` 在应用根目录                                       |
| 路径别名 | `@/*` → `src/*`（WXT 生成 types，tsconfig 显式覆盖保持一致）                                            |
| 入口命名 | `popup` / `dashboard` 目录下的 `index.html` 自动产出同名 HTML                                           |
| 权限基线 | `storage` + `activeTab` + `scripting`；全站权限为 optional                                              |
| Firefox  | 仅 MV3；`background.scripts`（Event Page），`strict_min_version 128`                                    |
| 锁文件   | `pnpm-lock.yaml` 必须提交；不提交 `node_modules` / `.output` / `.wxt`                                   |
| 扫描器   | unlisted script 输出到 `scanner.js`，由 Background 按需注入；不要加 `matches`                           |
| 匹配分层 | `core/matching` 保持纯 TS；UUID/网络/存储只能出现在 infra 与 background                                 |
| AI 契约  | 改 `packages/shared` 后必须 `pnpm --filter @jobpilot/shared build` 重新生成 schema，再跑 `pnpm ai:test` |

---

## 8. 常见问题

| 现象                                          | 原因                            | 处理                                                             |
| --------------------------------------------- | ------------------------------- | ---------------------------------------------------------------- |
| `ERR_PNPM_IGNORED_BUILDS: esbuild`            | pnpm 12 拦截构建脚本            | 确认 `onlyBuiltDependencies: [esbuild]` 后重新 `pnpm install`    |
| `Package subpath './internal' is not defined` | plugin-react 6 与 Vite 7 不匹配 | 保留 workspace override 到 `@vitejs/plugin-react@^5.2.0`         |
| `Could not load .../infra/...`                | `@` 别名指向了项目根            | 使用 `srcDir: 'src'`，入口放在 `src/entrypoints`                 |
| `Cannot use JSX unless '--jsx'`               | tsconfig 未继承 JSX 设置        | 显式设置 `"jsx": "react-jsx"`                                    |
| Firefox 加载失败                              | manifest 版本或 `gecko.id` 缺失 | 检查 `firefox-mv3/manifest.json` 与 `strict_min_version`         |
| Playwright 启动无扩展                         | 使用了 headless shell           | `channel: 'chromium'` + `headless: true`                         |
| AI 请求 401                                   | token 不一致                    | 扩展「设置 → AI 访问令牌」与 `.env` 的 `JOBPILOT_TOKEN` 必须一致 |
| AI 请求 403                                   | CORS/Origin 被拒                | `.env` 的 `JOBPILOT_ALLOWED_ORIGINS` 加入扩展 origin             |
| 模型返回非 JSON                               | 模型能力不足                    | 换 14B 以上模型；降低 temperature；保留修复重试                  |
| 端口 8765 被占用                              | 其他进程                        | `netstat -ano                                                    | findstr :8765`，换端口并同步扩展设置 |
| 路径过长报错（Windows）                       | 260 字符限制                    | 项目已在较短路径下；避免深层嵌套                                 |

---

## 9. 安全注意事项

- `.env` 只存本机 token 与模型配置，**永不提交**。
- 扩展内的 API token 存 `storage.local` 前先加密；不得硬编码。
- 测试数据只用脱敏样本（假手机号 `13800000000`、`example.com` 邮箱）。
- 本地 AI 服务只监听 `127.0.0.1`，不要绑定 `0.0.0.0`。
