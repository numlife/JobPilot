// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { scanDocumentNow } from '@/scanner/scanner';

function stubLayout(root: ParentNode): void {
  for (const element of root.querySelectorAll<HTMLElement>('*')) {
    // SAFETY: happy-dom 不计算布局，测试里给所有元素一个固定可见矩形。
    element.getBoundingClientRect = () =>
      ({
        x: 0,
        y: 0,
        width: 120,
        height: 24,
        top: 0,
        left: 0,
        right: 120,
        bottom: 24,
        toJSON: () => ({}),
      }) as DOMRect;
  }
}

beforeEach(() => {
  document.body.innerHTML = `
    <form>
      <h2>基本信息</h2>
      <div>
        <label for="fullName">姓名</label>
        <input id="fullName" name="fullName" required maxlength="20" autocomplete="name" />
      </div>
      <div>
        <label for="degree">学历</label>
        <select id="degree" name="degree">
          <option value="">请选择</option>
          <option value="bachelor">本科</option>
          <option value="master">硕士</option>
        </select>
      </div>
      <fieldset>
        <legend>性别</legend>
        <label><input type="radio" name="gender" value="male" />男</label>
        <label><input type="radio" name="gender" value="female" />女</label>
      </fieldset>
      <h2>补充信息</h2>
      <div>
        <label for="bio">自我介绍</label>
        <textarea id="bio" name="bio"></textarea>
      </div>
      <h2>补充信息</h2>
      <div>
        <label for="bio">自我介绍</label>
        <textarea id="bio" name="bio"></textarea>
      </div>
      <input type="password" name="password" aria-label="密码" />
      <input type="text" name="captcha" aria-label="验证码" />
      <div hidden>
        <label for="hiddenField">隐藏字段</label>
        <input id="hiddenField" name="hiddenField" />
      </div>
      <input id="disabledField" name="disabledField" aria-label="禁用字段" disabled />
    </form>
  `;
  stubLayout(document);
});

describe('scanDocumentNow', () => {
  it('识别文本、多行、下拉与单选组，并解析标签与约束', async () => {
    const result = await scanDocumentNow(document);
    const labels = result.fields.map((field) => field.label);

    expect(labels).toEqual(expect.arrayContaining(['姓名', '自我介绍', '学历', '性别']));

    const name = result.fields.find((field) => field.label === '姓名');
    expect(name).toMatchObject({
      control: 'text',
      required: true,
      maxLength: 20,
      autocomplete: 'name',
      section: '基本信息',
      hasValue: false,
    });

    const degree = result.fields.find((field) => field.label === '学历');
    expect(degree?.control).toBe('select');
    expect(degree?.options.map((option) => option.label)).toEqual(['请选择', '本科', '硕士']);

    const bio = result.fields.find((field) => field.label === '自我介绍');
    expect(bio?.control).toBe('textarea');
    expect(bio?.section).toBe('补充信息');

    const gender = result.fields.find((field) => field.label === '性别');
    expect(gender?.control).toBe('radio');
    expect(gender?.options.map((option) => option.label)).toEqual(['男', '女']);
    expect(gender?.options.map((option) => option.value)).toEqual(['male', 'female']);
  });

  it('排除密码、验证码、隐藏与禁用字段', async () => {
    const result = await scanDocumentNow(document);
    const labels = result.fields.map((field) => field.label);

    expect(labels).not.toContain('密码');
    expect(labels).not.toContain('验证码');
    expect(labels).not.toContain('隐藏字段');
    expect(labels).not.toContain('禁用字段');

    expect(result.summary.skippedDangerous).toBe(2);
    expect(result.summary.skippedHidden).toBeGreaterThanOrEqual(2);
  });

  it('识别 open shadow root 内的字段', async () => {
    document.body.innerHTML = '<div id="host"></div>';
    const host = document.getElementById('host');
    expect(host).not.toBeNull();

    const shadow = (host as HTMLElement).attachShadow({ mode: 'open' });
    shadow.innerHTML =
      '<label for="shadowInput">影子字段</label><input id="shadowInput" name="shadowInput" />';
    stubLayout(shadow);

    const result = await scanDocumentNow(document);
    expect(result.fields).toHaveLength(1);
    expect(result.fields[0]?.label).toBe('影子字段');
    expect(result.fields[0]?.control).toBe('text');
  });

  it('同一页面重复扫描生成稳定的 fieldId', async () => {
    const first = await scanDocumentNow(document);
    const second = await scanDocumentNow(document);

    expect(first.fields.map((field) => field.fieldId)).toEqual(
      second.fields.map((field) => field.fieldId),
    );
  });

  it('有值字段标记 hasValue', async () => {
    const input = document.getElementById('fullName');
    expect(input).toBeInstanceOf(HTMLInputElement);
    (input as HTMLInputElement).value = '张三';

    const result = await scanDocumentNow(document);
    const name = result.fields.find((field) => field.label === '姓名');
    expect(name?.hasValue).toBe(true);
  });
});
