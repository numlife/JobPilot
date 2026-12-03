/** 本地资料加密字段的统一登记；网页采集以整份 JSON 加密，包含未知字段。 */
export type SensitiveTable = 'basics' | 'jobIntents' | 'capturedResumes';
export interface SensitiveFieldDef {
  table: SensitiveTable;
  field: string;
  type: 'string' | 'number';
}
export const SENSITIVE_FIELDS: readonly SensitiveFieldDef[] = [
  { table: 'capturedResumes', field: 'content', type: 'string' },
  { table: 'basics', field: 'birthDate', type: 'string' },
  { table: 'basics', field: 'phone', type: 'string' },
  { table: 'basics', field: 'email', type: 'string' },
  { table: 'basics', field: 'wechat', type: 'string' },
  { table: 'basics', field: 'idNumber', type: 'string' },
  { table: 'jobIntents', field: 'salaryMin', type: 'number' },
  { table: 'jobIntents', field: 'salaryMax', type: 'number' },
];
