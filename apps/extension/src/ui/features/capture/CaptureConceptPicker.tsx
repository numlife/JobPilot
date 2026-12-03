import { useState } from 'react';
import { CONCEPTS } from '@/core/matching/concepts';
import { Input } from '@/ui/components/Input';
import { Select } from '@/ui/components/Select';

const GROUP_LABELS: Record<string, string> = {
  basics: '基本信息',
  education: '教育经历',
  work: '工作经历',
  project: '项目经历',
  skill: '技能',
  certificate: '证书',
  award: '获奖',
  intent: '求职意向',
  qa: '问答',
};

export function CaptureConceptPicker({
  value,
  disabled,
  onChange,
}: {
  value: string | null;
  disabled: boolean;
  onChange: (value: string | null) => void;
}) {
  const [query, setQuery] = useState('');
  const options = CONCEPTS.filter(
    (concept) =>
      concept.concept === value ||
      [
        ...concept.aliases.zh,
        ...concept.aliases.en,
        GROUP_LABELS[concept.concept.split('.')[0] ?? ''] ?? '',
      ].some((alias) => alias.toLowerCase().includes(query.trim().toLowerCase())),
  ).map((concept) => ({
    value: concept.concept,
    label: `${GROUP_LABELS[concept.concept.split('.')[0] ?? ''] ?? '资料'} · ${concept.aliases.zh[0] ?? ''}`,
  }));
  return (
    <div className="space-y-2">
      <Input
        label="搜索资料字段"
        value={query}
        disabled={disabled}
        placeholder="例如：手机、学校、项目"
        onChange={(event) => setQuery(event.target.value)}
      />
      <Select
        label="保存到资料字段"
        value={value ?? ''}
        disabled={disabled}
        options={[{ value: '', label: '未归类（仅保存，暂不自动匹配）' }, ...options]}
        onChange={(selected) => onChange(selected || null)}
      />
    </div>
  );
}
