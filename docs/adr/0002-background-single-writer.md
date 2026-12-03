# ADR-0002：Background 作为 IndexedDB 唯一写者

- 状态：Accepted（待用户确认）
- 日期：2026-11-10

## 背景

扩展同时存在多个运行上下文：Background、Popup、Dashboard（独立标签页）、Content Script。每个上下文都能打开同一个 IndexedDB。若都允许写入，会出现：

- 同一记录并发写导致后写覆盖前写。
- 迁移竞争（一个上下文在升级，另一个在读写旧版本）。
- 事务跨越上下文无法原子化。

## 决策

**只有 Background 可以实例化 repository 并写库。** Popup / Dashboard 通过消息协议读写；Content Script 不接触数据库。

- 读：`profile.get`、`history.list` 等消息，返回已解密/已裁剪的数据。
- 写：`profile.update`、`history.record` 等消息，由 Background 串行处理。
- UI 侧仅保留 Zustand 只读缓存，以 `updatedAt` 判断失效。

## 理由

单写者把并发问题收敛到一个串行队列，配合 Dexie 事务即可保证一致性；UI 无状态化后，popup 关闭/重开不会产生半写状态。

## 后果

**正面**

- 无跨上下文事务冲突；迁移只有一个执行者。
- 便于统一做字段加密、审计日志、限流。
- UI 可替换（popup → dashboard → 未来侧边栏）而不影响存储层。

**负面**

- 所有读操作都异步，UI 需要 loading 态。
- Background 被回收时请求可能失败，需要重试与错误提示。
- 消息层必须严格校验，否则成为新的攻击面。

## 实施约束

1. `infra/db/database.ts` 只在 `entrypoints/background/index.ts` 中 import。
2. ESLint 限制 `ui/**` 与 `entrypoints/*.content/**` 不得 import `infra/db/**`。
3. 写操作串行队列：同一实体 ID 的更新必须排队，不得并行。
4. UI 不得假设消息即时返回；所有调用需超时与错误分支。

## 关联

- `PROJECT_SPEC.md` §2.1、§3-A、§7
- `AGENTS.md` §3.1
