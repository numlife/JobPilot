import { useEffect, useState } from 'react';
import { SkillInputSchema, type Skill, type SkillInput } from '@/core/profile/models';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import { Button } from '@/ui/components/Button';
import { Input } from '@/ui/components/Input';
import { Select } from '@/ui/components/Select';
import { ListCard, SectionShell } from '@/ui/features/profile/components/SectionShell';
import {
  EMPTY_SKILL,
  nullable,
  numberOrNull,
  toInput,
  useSaveAction,
} from '@/ui/features/profile/utils';

const LEVELS = [
  { value: '1', label: '1 · 入门' },
  { value: '2', label: '2 · 了解' },
  { value: '3', label: '3 · 熟练' },
  { value: '4', label: '4 · 精通' },
  { value: '5', label: '5 · 专家' },
];

export function SkillsSection({
  profileId,
  skills,
  onSaved,
}: {
  profileId: string;
  skills: Skill[];
  onSaved: () => void;
}) {
  const [items, setItems] = useState<SkillInput[]>(() =>
    skills.map((item) => toInput(SkillInputSchema, item)),
  );
  const action = useSaveAction(onSaved);

  useEffect(() => {
    setItems(skills.map((item) => toInput(SkillInputSchema, item)));
  }, [skills]);

  const update = (index: number, patch: Partial<SkillInput>) => {
    setItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
    action.markDirty();
  };

  return (
    <SectionShell
      title={messages.profile.skills}
      description={messages.profile.skillsHint}
      state={action.state}
      error={action.error}
      onSave={() =>
        void action.run(() =>
          sendMessage('profile.saveSection', {
            profileId,
            section: 'skills',
            inputs: items.filter((item) => item.name.trim() !== ''),
          }),
        )
      }
      action={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setItems((current) => [...current, { ...EMPTY_SKILL }]);
            action.markDirty();
          }}
        >
          {messages.profile.addSkill}
        </Button>
      }
    >
      {items.length === 0 ? (
        <p className="text-[12px] text-jp-muted">还没有技能。建议先填写 3–5 项核心技能。</p>
      ) : null}

      {items.map((item, index) => (
        <ListCard
          key={index}
          index={index}
          title={item.name}
          onRemove={() => {
            setItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
            action.markDirty();
          }}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="技能名称"
              value={item.name}
              onChange={(event) => update(index, { name: event.target.value })}
              placeholder="Go / PostgreSQL / Kubernetes"
            />
            <Input
              label="分类"
              value={item.category}
              onChange={(event) => update(index, { category: event.target.value })}
              placeholder="编程语言 / 框架 / 工具"
            />
            <Select
              label="熟练度"
              value={String(item.level)}
              options={LEVELS}
              onChange={(value) => update(index, { level: Number(value) })}
            />
            <Input
              label="使用年限"
              type="number"
              min={0}
              max={50}
              step={0.5}
              value={item.years === null ? '' : String(item.years)}
              onChange={(event) => update(index, { years: numberOrNull(event.target.value) })}
            />
          </div>
          <Input
            label="佐证"
            value={item.evidence ?? ''}
            onChange={(event) => update(index, { evidence: nullable(event.target.value) })}
            placeholder="用于什么项目、解决了什么问题"
            hint="有具体项目佐证时，匹配与生成会更可信。"
          />
        </ListCard>
      ))}
    </SectionShell>
  );
}
