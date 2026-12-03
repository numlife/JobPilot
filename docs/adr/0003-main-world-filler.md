# ADR-0003：填写在 MAIN world 执行，扫描在 ISOLATED world

- 状态：Accepted（待用户确认）
- 日期：2026-11-10

## 背景

现代网申系统大量使用 React / Vue 受控组件。直接在 Content Script（ISOLATED world）里写 `element.value = x` 有两个问题：

1. React 的 `_valueTracker` 记录了旧值，直接赋值会被判定为「未变化」，`onChange` 不触发，组件状态与 DOM 脱节，提交时拿到空值。
2. 部分框架在 `blur` 时用内部 state 回写 DOM，把刚填入的值覆盖掉。

## 决策

- **扫描**在 ISOLATED world 执行：只读 DOM，产出 `FieldDescriptor`，不写页面。
- **填写**在 MAIN world 执行：
  - 由 Background 通过 `scripting.executeScript({ world: 'MAIN', args: [...] })` 注入。
  - ISOLATED 与 MAIN 之间用 `window.postMessage` 通信，携带每次注入随机生成的 128-bit `nonce`。
  - MAIN 侧使用原型链上的原生 setter，并同步 `_valueTracker`，再派发 `input` / `change` / `blur`。

## 理由

只有页面 realm 的原生 setter 与事件才会被框架的合成事件系统识别。MAIN world 是唯一能可靠做到这一点的位置。

## 后果

**正面**

- React / Vue 受控组件可正确同步。
- 可对不同框架实现独立适配器，策略可测试。
- ISOLATED 侧仍保持「不执行页面代码」的安全边界。

**负面**

- MAIN world 脚本与页面共享全局环境，必须避免污染 `window`、避免被页面脚本干扰。
- Firefox 对 `world: 'MAIN'` 的支持依版本而异，需要回退路径（`wrappedJSObject` 或页面内注入）。
- 跨 realm 消息必须做来源与 nonce 校验。

## 安全约束

1. MAIN 桥不暴露任何全局变量/函数，逻辑封装在闭包内，执行后移除监听。
2. 只接受 `event.source === window` 且 `nonce` 全等的消息。
3. 只接受结构化 `FillAction[]`，不接受函数、字符串代码、选择器表达式。
4. 单次消息 ≤ 512 KiB，超出分帧。
5. 绝不调用 `form.submit()` / `requestSubmit()` / 点击提交按钮。

## 关联

- `PROJECT_SPEC.md` §2.1、§3-E、§9.2
- `AGENTS.md` §6（S7、S8）
