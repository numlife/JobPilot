import { describe, expect, it } from 'vitest';
import { redact, redactName } from '@/infra/logging/redact';

describe('redact', () => {
  it('手机号只保留前 3 后 2', () => {
    expect(redact('联系电话 13800138000，请工作日联系')).toBe('联系电话 138******00，请工作日联系');
  });

  it('邮箱只保留首字符与域名', () => {
    expect(redact('邮箱：zhangsan@example.com')).toBe('邮箱：z***@example.com');
  });

  it('18 位证件号只保留前 3 后 2', () => {
    expect(redact('证件号 330102199001011234')).toBe('证件号 330*************34');
  });

  it('普通文本保持不变', () => {
    expect(redact('浙江大学 计算机科学与技术 硕士')).toBe('浙江大学 计算机科学与技术 硕士');
  });
});

describe('redactName', () => {
  it('只保留姓氏', () => {
    expect(redactName('张三丰')).toBe('张**');
  });

  it('空字符串安全返回', () => {
    expect(redactName('   ')).toBe('');
  });
});
