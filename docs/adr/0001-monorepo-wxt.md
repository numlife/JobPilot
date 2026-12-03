# ADR-0001：pnpm monorepo + WXT + 独立 FastAPI 服务

- 状态：Accepted（待用户确认）
- 日期：2026-11-10
- 决策者：架构设计

## 背景

需要一套代码同时产出 Chrome、Edge、Firefox 扩展，扩展要与本地 AI 服务共享数据结构，还要能对领域逻辑做快速单测。

## 决策

1. 采用 **pnpm workspace monorepo**：
   - `apps/extension`：WXT + TypeScript + React。
   - `apps/ai-service`：Python FastAPI（可选组件）。
   - `packages/shared`：Zod 契约与字段词典，前后端唯一契约源。
2. 扩展框架选 **WXT**，由它按目标浏览器生成 manifest 与后台形态（Chromium Service Worker / Firefox Event Page）。
3. AI 服务独立进程，通过 `127.0.0.1:8765` 的 HTTP 接口通信，不嵌入扩展。

## 理由

- 三浏览器差异（后台模型、`scripting` 能力、manifest 字段）集中由框架处理，业务代码只写一次。
- 契约包让 TypeScript 与 Python 使用同一份 schema，避免字段漂移。
- AI 服务独立部署，便于换模型、换机器、单独升级，也保证「AI 不可用不影响基础功能」。

## 后果

**正面**

- 领域代码（匹配、填写策略）可被 Node 单测直接引用。
- 三套产物一次构建；依赖去重，安装体积可控。
- 后端可独立做压测与模型调优。

**负面 / 代价**

- 需要维护 workspace 依赖图与构建顺序。
- WXT 的抽象层在极端场景可能挡路（需允许 `wxt.config.ts` 做浏览器差异化配置）。
- Python 与 Node 两套工具链，环境准备成本更高。

## 备选方案

| 方案                    | 放弃原因                           |
| ----------------------- | ---------------------------------- |
| Plasmo                  | Firefox 支持较弱，抽象层更难定制   |
| 手写 manifest + webpack | 三浏览器差异要自己维护，成本高     |
| AI 逻辑直接放进扩展     | 包体大、模型调用受限、无法独立升级 |

## 关联

- `PROJECT_SPEC.md` §2.3、§11
- `AGENTS.md` §1
