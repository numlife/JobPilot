import { useEffect, useState } from 'react';
import {
  BasicInfoInputSchema,
  GENDERS,
  GENDER_LABELS,
  type BasicInfo,
  type BasicInfoInput,
} from '@/core/profile/models';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import { Input } from '@/ui/components/Input';
import { Select } from '@/ui/components/Select';
import { Textarea } from '@/ui/components/Textarea';
import { SectionShell } from '@/ui/features/profile/components/SectionShell';
import { nullable, toInput, useSaveAction } from '@/ui/features/profile/utils';

export function BasicsSection({
  profileId,
  basics,
  onSaved,
}: {
  profileId: string;
  basics: BasicInfo;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<BasicInfoInput>(() => toInput(BasicInfoInputSchema, basics));
  const action = useSaveAction(onSaved);

  useEffect(() => {
    setForm(toInput(BasicInfoInputSchema, basics));
  }, [basics]);

  const patch = (next: Partial<BasicInfoInput>) => {
    setForm((current) => ({ ...current, ...next }));
    action.markDirty();
  };

  return (
    <SectionShell
      title={messages.profile.basics}
      description={messages.profile.basicsHint}
      state={action.state}
      error={action.error}
      onSave={() =>
        void action.run(() => sendMessage('profile.saveBasics', { profileId, input: form }))
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label="姓名"
          value={form.fullName}
          onChange={(event) => patch({ fullName: event.target.value })}
          placeholder="张三"
        />
        <Select
          label="性别"
          value={form.gender ?? ''}
          options={[
            { value: '', label: '未填写' },
            ...GENDERS.map((gender) => ({ value: gender, label: GENDER_LABELS[gender] })),
          ]}
          onChange={(value) =>
            patch({ gender: value === '' ? null : (value as BasicInfoInput['gender']) })
          }
        />
        <Input
          label="出生日期"
          type="date"
          value={form.birthDate ?? ''}
          onChange={(event) => patch({ birthDate: nullable(event.target.value) })}
        />
        <Input
          label="手机号"
          value={form.phone ?? ''}
          onChange={(event) => patch({ phone: nullable(event.target.value) })}
          placeholder="13800138000"
          inputMode="tel"
        />
        <Input
          label="邮箱"
          type="email"
          value={form.email ?? ''}
          onChange={(event) => patch({ email: nullable(event.target.value) })}
          placeholder="you@example.com"
        />
        <Input
          label="微信号"
          value={form.wechat ?? ''}
          onChange={(event) => patch({ wechat: nullable(event.target.value) })}
        />
        <Input
          label="证件号"
          value={form.idNumber ?? ''}
          onChange={(event) => patch({ idNumber: nullable(event.target.value) })}
          hint="加密保存；网申需要时才会使用"
        />
        <Input
          label="现居地"
          value={form.location ?? ''}
          onChange={(event) => patch({ location: nullable(event.target.value) })}
          placeholder="浙江省杭州市"
        />
        <Input
          label="籍贯 / 生源地"
          value={form.hometown ?? ''}
          onChange={(event) => patch({ hometown: nullable(event.target.value) })}
        />
        <Input
          label="政治面貌"
          value={form.politicalStatus ?? ''}
          onChange={(event) => patch({ politicalStatus: nullable(event.target.value) })}
          placeholder="中共党员 / 共青团员 / 群众"
        />
        <Input
          label="个人主页"
          value={form.website ?? ''}
          onChange={(event) => patch({ website: nullable(event.target.value) })}
          placeholder="https://"
          hint="需包含 https://"
        />
        <Input
          label="GitHub"
          value={form.github ?? ''}
          onChange={(event) => patch({ github: nullable(event.target.value) })}
          placeholder="https://github.com/..."
        />
        <Input
          label="LinkedIn"
          value={form.linkedin ?? ''}
          onChange={(event) => patch({ linkedin: nullable(event.target.value) })}
          placeholder="https://www.linkedin.com/in/..."
        />
      </div>

      <Textarea
        label="个人简介"
        rows={4}
        value={form.summary ?? ''}
        onChange={(event) => patch({ summary: nullable(event.target.value) })}
        hint="一段话概括背景、方向与优势；后续生成内容时会引用。"
        placeholder="计算机硕士，专注后端与数据平台，熟悉 Go / PostgreSQL / Kubernetes。"
      />
    </SectionShell>
  );
}
