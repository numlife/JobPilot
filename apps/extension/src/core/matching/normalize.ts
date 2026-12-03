/**
 * Tier1 / Tier2 共用的文本归一化。
 * 全部为纯函数，便于 table-driven 单测与三端复用。
 */

const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF]/g;
// 控制字符必须显式剔除，避免页面文本污染日志与 Prompt。
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001F\u007F]/g;
const REQUIRED_MARKER = /[（(]\s*(必填|必选|选填|可选|required|optional)\s*[)）]/gi;
const HINT_PREFIX =
  /^(?:请(?:输入|填写|选择|上传|提供)(?:您的|你的)?|例如|比如|示例|如|例|eg|e\.g|please\s+(?:enter|input|select|provide|upload))\s*[:：]?\s*/i;
const PUNCTUATION = /[^\p{L}\p{N}]+/gu;

/** 常见同义写法 → 标准写法，降低词典别名膨胀。 */
const SYNONYMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/毕业院校|就读院校|所在院校|院校名称/g, '学校'],
  [/所学专业|专业名称/g, '专业'],
  [/手机号码|手机号|联系电话|联系方式/g, '手机'],
  [/电子邮箱|邮件地址|邮箱地址/g, '邮箱'],
  [/身份证号码|身份证号|证件号码/g, '身份证'],
  [/最高学历|学历层次/g, '学历'],
  [/出生年月日|出生年月|出生日期/g, '生日'],
  [/现居住地|现居地|所在城市|当前城市/g, '所在地'],
  [/开始日期|起始时间|入学时间|入学日期|入职日期/g, '开始时间'],
  [/结束日期|截止时间|毕业时间|毕业日期|离职时间|离职日期/g, '结束时间'],
  [/期望工作城市|期望工作地点|意向工作地点|意向城市|期望城市/g, '期望城市'],
  [/期望职位|意向岗位|应聘岗位|目标岗位/g, '期望岗位'],
  [/期望月薪|薪资要求|期望薪资/g, '期望薪资'],
  [/可入职时间|最快入职时间|最快到岗/g, '到岗时间'],
  [/公司名称|工作单位|单位名称/g, '公司'],
  [/职位名称|岗位名称/g, '职位'],
];

export function stripInvisible(value: string): string {
  return value.replace(ZERO_WIDTH, '').replace(CONTROL, ' ');
}

/** 归一化为小写、空格分隔的检索串。 */
export function normalizeLabel(value: string): string {
  if (value === '') {
    return '';
  }

  let text = stripInvisible(value).normalize('NFKC').toLowerCase();
  text = text.replace(REQUIRED_MARKER, ' ');
  text = text.replace(/[*＊]/g, ' ');
  for (let index = 0; index < 3; index += 1) {
    const next = text.replace(HINT_PREFIX, '');
    if (next === text) {
      break;
    }
    text = next;
  }
  for (const [pattern, replacement] of SYNONYMS) {
    text = text.replace(pattern, replacement);
  }
  text = text.replace(PUNCTUATION, ' ').trim().replace(/\s+/g, ' ');
  return text;
}

/** 去掉所有空格，用于别名精确比对。 */
export function compactText(value: string): string {
  return normalizeLabel(value).replace(/\s+/g, '');
}

/** camelCase / snake_case / kebab-case → 词元数组。 */
export function tokenize(value: string): string[] {
  if (value === '') {
    return [];
  }
  const spaced = stripInvisible(value)
    .normalize('NFKC')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Za-z])([0-9])/g, '$1 $2');
  return normalizeLabel(spaced)
    .split(' ')
    .map((token) => token.trim())
    .filter((token) => token !== '' && token.length <= 24);
}

/** 字符二元组；用于短标签的相似度。 */
export function bigrams(value: string): Set<string> {
  const compact = value.replace(/\s+/g, '');
  const result = new Set<string>();
  if (compact.length === 0) {
    return result;
  }
  if (compact.length === 1) {
    result.add(compact);
    return result;
  }
  for (let index = 0; index < compact.length - 1; index += 1) {
    result.add(compact.slice(index, index + 2));
  }
  return result;
}

/** Dice 系数：0~1。 */
export function diceCoefficient(left: string, right: string): number {
  if (left === right) {
    return left === '' ? 0 : 1;
  }
  const a = bigrams(left);
  const b = bigrams(right);
  if (a.size === 0 || b.size === 0) {
    return 0;
  }
  let shared = 0;
  for (const gram of a) {
    if (b.has(gram)) {
      shared += 1;
    }
  }
  return (2 * shared) / (a.size + b.size);
}

/** Levenshtein 距离，超过上限提前返回。 */
export function editDistance(left: string, right: string, limit = 4): number {
  if (left === right) {
    return 0;
  }
  if (Math.abs(left.length - right.length) > limit) {
    return limit + 1;
  }
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      const value = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + cost,
      );
      current.push(value);
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > limit) {
      return limit + 1;
    }
    previous = current;
  }
  return previous[right.length] ?? limit + 1;
}

/** Jaccard 相似度，用于 name/id 词元。 */
export function jaccard(left: string[], right: string[]): number {
  if (left.length === 0 || right.length === 0) {
    return 0;
  }
  const a = new Set(left);
  const b = new Set(right);
  let shared = 0;
  for (const item of a) {
    if (b.has(item)) {
      shared += 1;
    }
  }
  return shared / (a.size + b.size - shared);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** 学习映射的标签签名：归一化标签 + 控件类型。 */
export function labelSignature(label: string, control: string): string {
  return `${normalizeLabel(label)}|${control}`;
}
