/** 扫描与匹配的硬限制，扩展与 AI 服务共用。 */
export const LIMITS = {
  /** 单次扫描最多字段数 */
  maxFieldsPerScan: 800,
  /** 单次 AI 匹配请求最多字段数 */
  maxFieldsPerRequest: 200,
  /** 单次请求最多证据条数 */
  maxEvidencePerRequest: 40,
  /** 单条证据最大字符数 */
  maxEvidenceChars: 300,
  /** 页面文本截断长度 */
  maxContextChars: 240,
  /** 消息体上限（字节） */
  maxMessageBytes: 1024 * 1024,
} as const;
