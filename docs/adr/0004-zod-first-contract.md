# ADR-0004：Zod 作为契约唯一源，生成 JSON Schema 供 Python 校验

- 状态：Accepted（待用户确认）
- 日期：2026-11-10

## 背景

扩展（TypeScript）与 AI 服务（Python）需要交换 `FieldDescriptor`、`MatchRequest`、`MatchResponse` 等结构。手写两套类型必然漂移：字段改名、枚举增减、可空性不一致，往往在联调时才发现。

## 决策

1. 契约定义在 `packages/shared/src/contracts/*.ts`，使用 **Zod**。
2. 构建时生成 JSON Schema 到 `packages/shared/dist/json-schema/*.json`。
3. Python 侧用 Pydantic v2 模型（字段与枚举对齐），并在测试中用生成的 JSON Schema 校验同一批 golden fixtures。
4. CI 必须跑 `pnpm test:contract`：任一字段不一致即失败。

## 理由

Zod 同时提供运行时校验与静态类型推导，是扩展侧唯一需要的工具；JSON Schema 是跨语言中立格式，Pydantic 可直接消费。

## 后果

**正面**

- 扩展侧「解析即校验」，AI 返回的脏数据无法进入业务。
- Python 侧可用同一份 schema 做响应校验与文档生成。
- 契约变更有明确的失败信号，而不是线上才炸。

**负面**

- 需要维护生成脚本与 golden fixtures。
- Zod → JSON Schema 对某些特性（`transform`、`refine`）支持有限，契约中应避免使用，把业务校验放在 schema 之外。
- Python 模型需手写或半自动生成，仍有少量重复。

## 约束

1. 契约字段只用：`object`、`array`、`string`、`number`、`boolean`、`enum`、`union`（可辨识）、`optional`、`nullable`。
2. 禁止在契约中使用 `transform` / `refine` / `superRefine`；这些放在 `core/validation`。
3. 所有对象 `additionalProperties: false`（Zod `.strict()`）。
4. 新增字段必须同时更新：Zod、Pydantic、golden fixture、契约测试。
5. 破坏性变更升 `/v2`，不静默改 `/v1`。

## 备选方案

| 方案                    | 放弃原因                                |
| ----------------------- | --------------------------------------- |
| OpenAPI 手写 → 双向生成 | 维护成本高，扩展侧仍需 Zod 做运行时校验 |
| 只用 TypeScript 类型    | 无运行时校验，AI 输出不可信             |
| 只用 Pydantic，TS 手写  | 漂移风险最高                            |

## 关联

- `PROJECT_SPEC.md` §4.4、§6.4、§6.5
- `AGENTS.md` §5.1
