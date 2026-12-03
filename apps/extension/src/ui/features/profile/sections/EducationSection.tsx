import { useEffect, useState } from 'react';
import {
  DEGREES,
  DEGREE_LABELS,
  EducationInputSchema,
  type Education,
  type EducationInput,
} from '@/core/profile/models';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import { Button } from '@/ui/components/Button';
import { Input } from '@/ui/components/Input';
import { Select } from '@/ui/components/Select';
import { Textarea } from '@/ui/components/Textarea';
import { ListCard, SectionShell } from '@/ui/features/profile/components/SectionShell';
import { EMPTY_EDUCATION, nullable, toInput, useSaveAction } from '@/ui/features/profile/utils';

export function EducationSection({
  profileId,
  educations,
  onSaved,
}: {
  profileId: string;
  educations: Education[];
  onSaved: () => void;
}) {
  const [items, setItems] = useState<EducationInput[]>(() =>
    educations.map((item) => toInput(EducationInputSchema, item)),
  );
  const action = useSaveAction(onSaved);

  useEffect(() => {
    setItems(educations.map((item) => toInput(EducationInputSchema, item)));
  }, [educations]);

  const update = (index: number, patch: Partial<EducationInput>) => {
    setItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
    action.markDirty();
  };

  return (
    <SectionShell
      title={messages.profile.education}
      description={messages.profile.educationHint}
      state={action.state}
      error={action.error}
      onSave={() =>
        void action.run(() =>
          sendMessage('profile.saveSection', {
            profileId,
            section: 'educations',
            inputs: items.filter((item) => item.school.trim() !== ''),
          }),
        )
      }
      action={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setItems((current) => [...current, { ...EMPTY_EDUCATION }]);
            action.markDirty();
          }}
        >
          {messages.profile.addEducation}
        </Button>
      }
    >
      {items.length === 0 ? (
        <p className="text-[12px] text-jp-muted">
          还没有教育经历。点击右上角「添加教育经历」开始填写。
        </p>
      ) : null}

      {items.map((item, index) => (
        <ListCard
          key={index}
          index={index}
          title={item.school}
          onRemove={() => {
            setItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
            action.markDirty();
          }}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="学校"
              value={item.school}
              onChange={(event) => update(index, { school: event.target.value })}
              placeholder="浙江大学"
            />
            <Input
              label="专业"
              value={item.major}
              onChange={(event) => update(index, { major: event.target.value })}
              placeholder="计算机科学与技术"
            />
            <Select
              label="学历"
              value={item.degree}
              options={DEGREES.map((degree) => ({
                value: degree,
                label: DEGREE_LABELS[degree],
              }))}
              onChange={(value) =>
                update(index, {
                  degree: DEGREES.find((degree) => degree === value) ?? 'bachelor',
                })
              }
            />
            <Input
              label="城市"
              value={item.city ?? ''}
              onChange={(event) => update(index, { city: nullable(event.target.value) })}
            />
            <Input
              label="入学时间"
              type="month"
              value={item.startDate ?? ''}
              onChange={(event) => update(index, { startDate: nullable(event.target.value) })}
            />
            <Input
              label="毕业时间"
              type="month"
              value={item.endDate ?? ''}
              onChange={(event) => update(index, { endDate: nullable(event.target.value) })}
            />
            <Input
              label="GPA / 绩点"
              value={item.gpa ?? ''}
              onChange={(event) => update(index, { gpa: nullable(event.target.value) })}
              placeholder="3.8/4.0"
            />
            <Input
              label="排名"
              value={item.rank ?? ''}
              onChange={(event) => update(index, { rank: nullable(event.target.value) })}
              placeholder="前 10%"
            />
          </div>
          <Textarea
            label="在校经历 / 研究方向"
            rows={3}
            value={item.description ?? ''}
            onChange={(event) => update(index, { description: nullable(event.target.value) })}
            hint="可写导师方向、核心课程、实验室工作；不要写无法证实的内容。"
          />
        </ListCard>
      ))}
    </SectionShell>
  );
}
