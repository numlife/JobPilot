import { labelSignature } from '@/core/matching/normalize';

/** 学习映射的标签签名：归一化标签 + 控件类型，避免跨控件误用。 */
export function mappingSignature(label: string, control: string): string {
  return labelSignature(label, control);
}

/** 只保留 host 与 pathname，丢弃 query/hash（可能含 token 或姓名）。 */
export function splitUrl(url: string): { host: string; path: string } {
  try {
    const parsed = new URL(url);
    return { host: parsed.host, path: parsed.pathname };
  } catch {
    return { host: '', path: '' };
  }
}
