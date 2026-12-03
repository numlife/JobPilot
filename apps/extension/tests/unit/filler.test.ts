// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import type { FillAction } from '@/core/filling/schema';
import {
  captureBefore,
  fillLocated,
  readActual,
  restoreLocated,
  verifyLocated,
} from '@/filler/strategies';
import { locateFields } from '@/scanner/locate';
import { scanDocumentNow } from '@/scanner/scanner';

function stubRect(element: Element): void {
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

function stubLayout(root: ParentNode): void {
  for (const element of root.querySelectorAll('*')) {
    stubRect(element);
  }
}

function action(
  fieldId: string,
  values: string[],
  overrides: Partial<Omit<FillAction, 'fieldId' | 'values'>> = {},
): FillAction {
  return {
    fieldId,
    label: overrides.label ?? '字段',
    control: overrides.control ?? 'text',
    concept: overrides.concept ?? null,
    values,
    display: overrides.display ?? values[0] ?? '',
  };
}

function idOf(label: string): string {
  const scanField = locateFields(document);
  for (const [fieldId, located] of scanField) {
    if (located.element.id === label || located.element.getAttribute('name') === label) {
      return fieldId;
    }
  }
  throw new Error(`field not found: ${label}`);
}

let trackerValue = '';

beforeEach(() => {
  document.body.innerHTML = `
    <form id="form">
      <label for="name">姓名</label>
      <input id="name" name="name" />

      <label for="intro">自我介绍</label>
      <textarea id="intro" name="intro"></textarea>

      <label for="degree">学历</label>
      <select id="degree" name="degree">
        <option value="">请选择</option>
        <option value="bachelor">本科</option>
        <option value="master">硕士</option>
      </select>

      <fieldset>
        <legend>性别</legend>
        <label><input type="radio" name="gender" value="male" />男</label>
        <label><input type="radio" name="gender" value="female" />女</label>
      </fieldset>

      <fieldset>
        <legend>到岗时间</legend>
        <label><input type="checkbox" name="arrival" value="now" />立即</label>
        <label><input type="checkbox" name="arrival" value="month" />一个月内</label>
      </fieldset>

      <label for="birth">出生日期</label>
      <input id="birth" name="birth" type="date" />

      <label for="bio">个人简介</label>
      <div id="bio" contenteditable="true"></div>

      <label for="city">期望城市</label>
      <div id="city" role="combobox" aria-controls="city-list" tabindex="0">请选择城市</div>

      <label for="short">短字段</label>
      <input id="short" name="short" maxlength="5" />

      <label for="pwd">登录密码</label>
      <input id="pwd" name="password" type="password" />

      <label for="reactName">React 姓名</label>
      <input id="reactName" />
      <span id="reactEcho"></span>
    </form>
  `;
  stubLayout(document);

  // 模拟 React：实例上安装受控 value setter + _valueTracker。
  const reactInput = document.getElementById('reactName') as HTMLInputElement;
  const proto = Object.getPrototypeOf(reactInput) as object;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  trackerValue = '';
  Object.defineProperty(reactInput, 'value', {
    configurable: true,
    get(this: HTMLInputElement) {
      return descriptor?.get?.call(this) as string;
    },
    set(this: HTMLInputElement, next: string) {
      descriptor?.set?.call(this, next);
      trackerValue = next;
    },
  });
  (
    reactInput as unknown as { _valueTracker: { setValue: (value: string) => void } }
  )._valueTracker = {
    setValue(value: string) {
      trackerValue = value;
    },
  };
  const echo = document.getElementById('reactEcho');
  reactInput.addEventListener('input', () => {
    if (trackerValue !== reactInput.value) {
      trackerValue = reactInput.value;
      if (echo !== null) {
        echo.textContent = reactInput.value;
      }
    }
  });

  // 自定义下拉：点击后挂载选项列表。
  const trigger = document.getElementById('city') as HTMLElement;
  trigger.addEventListener('click', () => {
    if (document.getElementById('city-list') !== null) {
      return;
    }
    const list = document.createElement('ul');
    list.id = 'city-list';
    list.innerHTML = '<li role="option">杭州</li><li role="option">上海</li>';
    for (const item of Array.from(list.querySelectorAll('li'))) {
      stubRect(item);
      item.addEventListener('click', () => {
        trigger.textContent = item.textContent;
        list.remove();
      });
    }
    document.body.appendChild(list);
  });
});

describe('字段定位与扫描器一致', () => {
  it('fieldId 集合完全一致', async () => {
    const scan = await scanDocumentNow(document);
    const located = locateFields(document);
    const scanIds = new Set(scan.fields.map((field) => field.fieldId));
    const locatedIds = new Set(located.keys());

    expect([...scanIds].sort()).toEqual([...locatedIds].sort());
  });

  it('密码字段不进入定位索引', () => {
    const located = locateFields(document);
    const ids = [...located.values()].map((item) => item.element.id);
    expect(ids).not.toContain('pwd');
  });
});

describe('填写策略', () => {
  it('文本：原生 setter 后 React 受控状态同步', async () => {
    const located = locateFields(document).get(idOf('reactName'));
    expect(located).toBeDefined();
    const outcome = await fillLocated(
      located!,
      action(idOf('reactName'), ['李四'], { label: 'React 姓名' }),
    );
    expect(outcome.state).toBe('ok');
    expect((document.getElementById('reactName') as HTMLInputElement).value).toBe('李四');
    expect(document.getElementById('reactEcho')?.textContent).toBe('李四');
  });

  it('下拉：按选项文本匹配并写入 option value', async () => {
    const fieldId = idOf('degree');
    const located = locateFields(document).get(fieldId);
    const outcome = await fillLocated(
      located!,
      action(fieldId, ['master'], { control: 'select', display: '硕士' }),
    );
    expect(outcome.state).toBe('ok');
    expect((document.getElementById('degree') as HTMLSelectElement).value).toBe('master');
    expect(
      verifyLocated(
        located!,
        action(fieldId, ['master'], { control: 'select', display: '硕士' }),
        '硕士',
      ).verified,
    ).toBe(true);
  });

  it('单选：按 value 选中并校验集合', async () => {
    const fieldId = idOf('gender');
    const located = locateFields(document).get(fieldId);
    const outcome = await fillLocated(
      located!,
      action(fieldId, ['female'], { control: 'radio', display: '女' }),
    );
    expect(outcome.state).toBe('ok');
    const female = document.querySelector<HTMLInputElement>('input[name="gender"][value="female"]');
    expect(female?.checked).toBe(true);
    expect(
      verifyLocated(located!, action(fieldId, ['female'], { control: 'radio' }), '女').verified,
    ).toBe(true);
  });

  it('多选：按 value 集合勾选', async () => {
    const fieldId = idOf('arrival');
    const located = locateFields(document).get(fieldId);
    const outcome = await fillLocated(
      located!,
      action(fieldId, ['now', 'month'], { control: 'checkbox', display: '立即、一个月内' }),
    );
    expect(outcome.state).toBe('ok');
    const checked = Array.from(
      document.querySelectorAll<HTMLInputElement>('input[name="arrival"]:checked'),
    ).map((input) => input.value);
    expect(checked.sort()).toEqual(['month', 'now']);
  });

  it('日期：YYYY-MM 自动补全为当月第一天', async () => {
    const fieldId = idOf('birth');
    const located = locateFields(document).get(fieldId);
    const outcome = await fillLocated(
      located!,
      action(fieldId, ['2023-09'], { control: 'date', display: '2023-09' }),
    );
    expect(outcome.state).toBe('ok');
    expect((document.getElementById('birth') as HTMLInputElement).value).toBe('2023-09-01');
    expect(
      verifyLocated(located!, action(fieldId, ['2023-09'], { control: 'date' }), '2023-09-01')
        .verified,
    ).toBe(true);
  });

  it('富文本：写入并回读', async () => {
    const fieldId = idOf('bio');
    const located = locateFields(document).get(fieldId);
    const outcome = await fillLocated(
      located!,
      action(fieldId, ['专注分布式系统'], { control: 'contenteditable' }),
    );
    expect(outcome.state).toBe('ok');
    expect(document.getElementById('bio')?.textContent).toBe('专注分布式系统');
    expect(
      verifyLocated(located!, action(fieldId, ['专注分布式系统']), '专注分布式系统').verified,
    ).toBe(true);
  });

  it('自定义下拉：点击触发器并选中选项', async () => {
    const fieldId = idOf('city');
    const located = locateFields(document).get(fieldId);
    const outcome = await fillLocated(
      located!,
      action(fieldId, ['杭州'], { control: 'custom-select', display: '杭州' }),
    );
    expect(outcome.state).toBe('ok');
    expect(document.getElementById('city')?.textContent).toBe('杭州');
  });

  it('自定义下拉无选项时标记 unsupported', async () => {
    const fieldId = idOf('city');
    const located = locateFields(document).get(fieldId);
    const outcome = await fillLocated(
      located!,
      action(fieldId, ['不存在的城市'], { control: 'custom-select', display: '不存在的城市' }),
    );
    expect(outcome.state).toBe('unsupported');
    expect(outcome.reason).toBe('CUSTOM_SELECT_FAILED');
  });

  it('maxlength 截断并标记', async () => {
    const fieldId = idOf('short');
    const located = locateFields(document).get(fieldId);
    const outcome = await fillLocated(located!, action(fieldId, ['abcdefgh']));
    expect(outcome.state).toBe('ok');
    expect(outcome.truncated).toBe(true);
    expect((document.getElementById('short') as HTMLInputElement).value).toBe('abcde');
  });
});

describe('撤销', () => {
  it('恢复文本、下拉、单选与多选', async () => {
    const nameId = idOf('name');
    const name = locateFields(document).get(nameId)!;
    const beforeName = captureBefore(name);
    await fillLocated(name, action(nameId, ['张三']));
    expect(readActual(name)).toBe('张三');
    expect(restoreLocated(name, beforeName)).toBe(true);
    expect(readActual(name)).toBe('');

    const degreeId = idOf('degree');
    const degree = locateFields(document).get(degreeId)!;
    const beforeDegree = captureBefore(degree);
    await fillLocated(degree, action(degreeId, ['master'], { display: '硕士' }));
    expect(restoreLocated(degree, beforeDegree)).toBe(true);
    expect((document.getElementById('degree') as HTMLSelectElement).value).toBe('');

    const genderId = idOf('gender');
    const gender = locateFields(document).get(genderId)!;
    const beforeGender = captureBefore(gender);
    await fillLocated(gender, action(genderId, ['female'], { control: 'radio' }));
    expect(restoreLocated(gender, beforeGender)).toBe(true);
    expect(
      document.querySelector<HTMLInputElement>('input[name="gender"][value="female"]')?.checked,
    ).toBe(false);

    const arrivalId = idOf('arrival');
    const arrival = locateFields(document).get(arrivalId)!;
    const beforeArrival = captureBefore(arrival);
    await fillLocated(arrival, action(arrivalId, ['now', 'month'], { control: 'checkbox' }));
    expect(restoreLocated(arrival, beforeArrival)).toBe(true);
    expect(
      document.querySelectorAll<HTMLInputElement>('input[name="arrival"]:checked').length,
    ).toBe(0);
  });
});
