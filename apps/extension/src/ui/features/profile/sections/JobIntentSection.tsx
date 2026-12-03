import { useEffect, useState } from 'react';
import {
  JOB_TYPE_LABELS,
  JOB_TYPES,
  JobIntentInputSchema,
  type JobIntent,
  type JobIntentInput,
} from '@/core/profile/models';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import { Input } from '@/ui/components/Input';
import { Select } from '@/ui/components/Select';
import { SectionShell } from '@/ui/features/profile/components/SectionShell';
import {
  formatList,
  nullable,
  numberOrNull,
  parseList,
  toInput,
  useSaveAction,
} from '@/ui/features/profile/utils';

const REMOTE_OPTIONS = [
  { value: '', label: '不限' },
  { value: 'true', label: '接受远程' },
  { value: 'false', label: '需现场办公' },
];

export function JobIntentSection({
  profileId,
  jobIntent,
  onSaved,
}: {
  profileId: string;
  jobIntent: JobIntent;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<JobIntentInput>(() => toInput(JobIntentInputSchema, jobIntent));
  const action = useSaveAction(onSaved);

  useEffect(() => {
    setForm(toInput(JobIntentInputSchema, jobIntent));
  }, [jobIntent]);

  const patch = (next: Partial<JobIntentInput>) => {
    setForm((current) => ({ ...current, ...next }));
    action.markDirty();
  };

  return (
    <SectionShell
      title={messages.profile.jobIntent}
      description={messages.profile.jobIntentHint}
      state={action.state}
      error={action.error}
      onSave={() =>
        void action.run(() => sendMessage('profile.saveJobIntent', { profileId, input: form }))
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label="期望城市"
          value={formatList(form.cities)}
          onChange={(event) => patch({ cities: parseList(event.target.value) })}
          hint="用逗号分隔，例如 杭州，上海。"
        />
        <Input
          label="期望岗位"
          value={formatList(form.roles)}
          onChange={(event) => patch({ roles: parseList(event.target.value) })}
          hint="用逗号分隔，例如 后端开发，平台工程。"
        />
        <Input
          label="期望行业"
          value={formatList(form.industries)}
          onChange={(event) => patch({ industries: parseList(event.target.value) })}
        />
        <Select
          label="求职类型"
          value={form.jobType}
          options={JOB_TYPES.map((type) => ({ value: type, label: JOB_TYPE_LABELS[type] }))}
          onChange={(value) =>
            patch({ jobType: JOB_TYPES.find((type) => type === value) ?? 'any' })
          }
        />
        <Input
          label="期望月薪下限（元）"
          type="number"
          min={0}
          step={1000}
          value={form.salaryMin === null ? '' : String(form.salaryMin)}
          onChange={(event) => patch({ salaryMin: numberOrNull(event.target.value) })}
          hint="加密保存，仅用于填写期望薪资字段。"
        />
        <Input
          label="期望月薪上限（元）"
          type="number"
          min={0}
          step={1000}
          value={form.salaryMax === null ? '' : String(form.salaryMax)}
          onChange={(event) => patch({ salaryMax: numberOrNull(event.target.value) })}
        />
        <Input
          label="可到岗时间"
          type="date"
          value={form.availableDate ?? ''}
          onChange={(event) => patch({ availableDate: nullable(event.target.value) })}
        />
        <Select
          label="远程意愿"
          value={form.remote === null ? '' : String(form.remote)}
          options={REMOTE_OPTIONS}
          onChange={(value) => patch({ remote: value === '' ? null : value === 'true' })}
        />
      </div>
    </SectionShell>
  );
}
