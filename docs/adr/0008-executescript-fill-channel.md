# ADR-0008：填写器用 `executeScript` 返回值回传，替代 `postMessage` 桥

- 状态：Accepted（替代 ADR-0003 中的「postMessage 桥」部分，保留 MAIN world 执行）
- 日期：2026-11-10

## 背景

ADR-0003 与 SPEC §9.2 原设计为：

1. ISOLATED 内容脚本注入 MAIN world 脚本；
2. 双方用 `window.postMessage` + nonce 通信；
3. 结果分帧回传。

实现阶段 4 时发现三个问题：

1. **可伪造**：`postMessage` 是页面可见通道，恶意页面可以监听、重放，甚至抢先发送伪造结果；nonce 只能降低概率，不能根除。
2. **需要常驻**：为了让桥可用，ISOLATED 侧必须常驻监听，与「用户点击后按需注入、用完即走」的权限模型冲突。
3. **复杂度**：分帧、序号、超时、卸载清理都要自己实现，且难以测试。

`chrome.scripting.executeScript` 支持在 `world: 'MAIN'` 中执行函数，并把返回值（包括 Promise 结果）直接回传给扩展。这条通道由浏览器进程实现，页面脚本无法观察或伪造。

## 决策

- 填写器仍以 **unlisted script** 构建（`filler.js`），由 background 在用户点击「填写」后注入 MAIN world。
- 注入后通过第二次 `executeScript({ world: 'MAIN', func, args })` 调用页面内的 `__jobpilotFiller.run(payloadJson)`，**结果作为返回值**回传。
- nonce 仍保留：请求与响应必须匹配，用于防止旧响应/串话；但不再承担「防伪造」职责。
- MAIN world 注入失败（例如 Firefox 版本不支持 `world`）时，自动回退到 ISOLATED，并在报告中标记 `world: 'isolated'`。
- 不再注入任何常驻 content script，不使用 `window.postMessage`。

## 理由

- **安全**：返回值通道不经过页面，页面无法读取填写结果或注入伪造结果。
- **简单**：不需要分帧、序号、监听器生命周期；单次调用返回完整结果。
- **可测**：E2E 直接断言 background 收到的报告，不需要调试消息竞态。
- **权限一致**：仍然只在用户操作后注入，不申请全站权限。

## 后果

**正面**

- 去掉了约 200 行桥接代码与一组竞态问题。
- 页面无法通过 `postMessage` 干扰填写。
- 超时、页面跳转都由一次 Promise 的成败表达，错误映射更直接。

**负面**

- 依赖 `scripting.executeScript` 的 `world` 与 Promise 返回值能力；Firefox 需 ≥128（与项目基线一致），旧版本回退到 ISOLATED。
- 单次返回体积受消息上限约束；当前最多 200 个字段结果，远低于限制。
- 页面在填写中途跳转时结果丢失，只能返回 `E_PAGE_CHANGED`，无法给出部分结果（撤销栈仍在 background，可重新扫描后重填）。

## 约束

1. 填写器**不得**通过 `window.postMessage`、`CustomEvent`、DOM 属性向外传递数据。
2. `run` 必须是幂等的安装：重复注入只覆盖同版本实现，不重复绑定监听器。
3. background 必须校验返回值的 nonce、Zod 结构与字段数量上限。
4. `world: 'isolated'` 回退必须在报告中显式标注，UI 可见。

## 关联

- `PROJECT_SPEC.md` §9.2、§9.7
- `AGENTS.md` §1.1、§6
- `apps/extension/src/entrypoints/filler.ts`
- `apps/extension/src/entrypoints/background/fill-service.ts`
