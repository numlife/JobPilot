// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { captureDocument } from '@/scanner/capture';
import { scanDocumentNow } from '@/scanner/scanner';

function visible(root: ParentNode): void {
  for (const element of root.querySelectorAll<HTMLElement>('*')) {
    element.getBoundingClientRect = () => new DOMRect(0, 0, 100, 30);
  }
}

beforeEach(() => {
  document.body.innerHTML = `<form>
    <label>姓名<input name="fullName" value="示例用户" readonly></label>
    <label>联系电话<input name="phone" value="13800000000" disabled></label>
    <label>学历<select><option value="">请选择</option><option value="code-9" selected>硕士</option></select></label>
    <fieldset><legend>性别</legend><label><input type="radio" name="gender" value="x" checked>女</label><label><input type="radio" name="gender" value="y">男</label></fieldset>
    <fieldset><legend>意向城市</legend><label><input type="checkbox" name="city" value="01" checked>上海</label><label><input type="checkbox" name="city" value="02" checked>杭州</label></fieldset>
    <label>自我介绍<textarea>示例经历\n第二行</textarea></label>
    <input aria-label="空字段" value="">
    <input aria-label="密码" type="password" value="never-capture-password">
    <input aria-label="验证码" value="never-capture-otp">
    <input aria-label="银行卡" value="never-capture-bank">
    <input aria-label="隐藏项" value="never-capture-hidden" hidden>
    <button type="submit">提交</button>
  </form>`;
  visible(document);
});

describe('显式采集已填网页', () => {
  it('读取当前值及选项显示文本，包含只读值；不改动表单、不提交、不读取危险项', async () => {
    let submits = 0;
    document.querySelector('form')?.addEventListener('submit', (event) => {
      submits += 1;
      event.preventDefault();
    });
    const before = document.body.innerHTML;
    const result = await captureDocument(document, false);
    expect(result.entries.map((item) => item.value)).toEqual([
      '示例用户',
      '13800000000',
      '硕士',
      '女',
      '上海、杭州',
      '示例经历\n第二行',
    ]);
    expect(JSON.stringify(result)).not.toContain('never-capture');
    expect(document.body.innerHTML).toBe(before);
    expect(submits).toBe(0);
  });

  it('普通扫描始终只返回字段描述，不夹带采集值', async () => {
    const result = await scanDocumentNow(document);
    expect(result.fields.some((item) => item.label === '姓名')).toBe(false);
    expect(result.fields.every((item) => !Object.hasOwn(item, 'value'))).toBe(true);
    expect(JSON.stringify(result.fields)).not.toContain('13800000000');
  });

  it('超长原文跳过并计数，不静默截断', async () => {
    const textarea = document.querySelector('textarea');
    if (textarea === null) throw new Error('fixture missing');
    textarea.value = '长'.repeat(5001);
    const result = await captureDocument(document, false);
    expect(result.omitted).toBe(1);
    expect(result.entries.some((entry) => entry.field.control === 'textarea')).toBe(false);
  });

  it('读取开放的 Shadow DOM 控件', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<input aria-label="项目名称" value="示例项目">';
    visible(shadow);
    const result = await captureDocument(document, false);
    expect(result.entries.some((entry) => entry.value === '示例项目')).toBe(true);
  });
});
