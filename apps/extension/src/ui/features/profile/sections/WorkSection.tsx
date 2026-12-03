import { useEffect, useState } from 'react';
import {
  EMPLOYMENT_LABELS,
  EMPLOYMENT_TYPES,
  WorkInputSchema,
  type Work,
  type WorkInput,
} from '@/core/profile/models';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import { Button } from '@/ui/components/Button';
import { Input } from '@/ui/components/Input';
import { Select } from '@/ui/components/Select';
import { Textarea } from '@/ui/components/Textarea';
import { ListCard, SectionShell } from '@/ui/features/profile/components/SectionShell';
import {
  EMPTY_WORK,
  formatList,
  nullable,
  parseList,
  toInput,
  useSaveAction,
} from '@/ui/features/profile/utils';

export function WorkSection({
  profileId,
  workExperiences,
  onSaved,
}: {
  profileId: string;
  workExperiences: Work[];
  onSaved: () => void;
}) {
  const [items, setItems] = useState<WorkInput[]>(() =>
    workExperiences.map((item) => toInput(WorkInputSchema, item)),
  );
  const action = useSaveAction(onSaved);

  useEffect(() => {
    setItems(workExperiences.map((item) => toInput(WorkInputSchema, item)));
  }, [workExperiences]);

  const update = (index: number, patch: Partial<WorkInput>) => {
    setItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
    action.markDirty();
  };

  return (
    <SectionShell
      title={messages.profile.work}
      description={messages.profile.workHint}
      state={action.state}
      error={action.error}
      onSave={() =>
        void action.run(() =>
          sendMessage('profile.saveSection', {
            profileId,
            section: 'workExperiences',
            inputs: items.filter((item) => item.company.trim() !== ''),
          }),
        )
      }
      action={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setItems((current) => [...current, { ...EMPTY_WORK }]);
            action.markDirty();
          }}
        >
          {messages.profile.addWork}
        </Button>
      }
    >
      {items.length === 0 ? (
        <p className="text-[12px] text-jp-muted">
          还没有工作或实习经历。没有经历也可以留空，不影响后续填写其他字段。
        </p>
      ) : null}

      {items.map((item, index) => (
        <ListCard
          key={index}
          index={index}
          title={item.company}
          onRemove={() => {
            setItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
            action.markDirty();
          }}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="公司 / 单位"
              value={item.company}
              onChange={(event) => update(index, { company: event.target.value })}
            />
            <Input
              label="部门"
              value={item.department}
              onChange={(event) => update(index, { department: event.target.value })}
            />
            <Input
              label="职位"
              value={item.title}
              onChange={(event) => update(index, { title: event.target.value })}
            />
            <Select
              label="性质"
              value={item.employmentType}
              options={EMPLOYMENT_TYPES.map((type) => ({
                value: type,
                label: EMPLOYMENT_LABELS[type],
              }))}
              onChange={(value) =>
                update(index, {
                  employmentType: EMPLOYMENT_TYPES.find((type) => type === value) ?? 'fullTime',
                })
              }
            />
            <Input
              label="城市"
              value={item.city ?? ''}
              onChange={(event) => update(index, { city: nullable(event.target.value) })}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="开始"
                type="month"
                value={item.startDate ?? ''}
                onChange={(event) => update(index, { startDate: nullable(event.target.value) })}
              />
              <Input
                label="结束"
                type="month"
                value={item.endDate ?? ''}
                onChange={(event) => update(index, { endDate: nullable(event.target.value) })}
              />
            </div>
          </div>

          <Textarea
            label="工作内容"
            rows={3}
            value={item.description ?? ''}
            onChange={(event) => update(index, { description: nullable(event.target.value) })}
            hint="写清职责范围与业务背景，避免空泛形容词。"
          />
          <Input
            label="主要成果"
            value={formatList(item.achievements)}
            onChange={(event) => update(index, { achievements: parseList(event.target.value) })}
            hint="用逗号分隔，每条一个可验证结果。"
          />
          <Input
            label="技术栈"
            value={formatList(item.techStack)}
            onChange={(event) => update(index, { techStack: parseList(event.target.value) })}
            hint="用逗号分隔，例如 Go，PostgreSQL，Kubernetes。"
          />
        </ListCard>
      ))}
    </SectionShell>
  );
}
