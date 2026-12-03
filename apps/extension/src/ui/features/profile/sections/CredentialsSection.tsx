import { useEffect, useState } from 'react';
import {
  AwardInputSchema,
  CertificateInputSchema,
  type Award,
  type AwardInput,
  type Certificate,
  type CertificateInput,
} from '@/core/profile/models';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import { Button } from '@/ui/components/Button';
import { Input } from '@/ui/components/Input';
import { Textarea } from '@/ui/components/Textarea';
import { ListCard, SectionShell } from '@/ui/features/profile/components/SectionShell';
import {
  EMPTY_AWARD,
  EMPTY_CERTIFICATE,
  nullable,
  toInput,
  useSaveAction,
} from '@/ui/features/profile/utils';

export function CertificatesSection({
  profileId,
  certificates,
  onSaved,
}: {
  profileId: string;
  certificates: Certificate[];
  onSaved: () => void;
}) {
  const [items, setItems] = useState<CertificateInput[]>(() =>
    certificates.map((item) => toInput(CertificateInputSchema, item)),
  );
  const action = useSaveAction(onSaved);

  useEffect(() => {
    setItems(certificates.map((item) => toInput(CertificateInputSchema, item)));
  }, [certificates]);

  const update = (index: number, patch: Partial<CertificateInput>) => {
    setItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
    action.markDirty();
  };

  return (
    <SectionShell
      title={`${messages.profile.certificates} · 证书`}
      description="只填写真实获得且可核验的证书。"
      state={action.state}
      error={action.error}
      onSave={() =>
        void action.run(() =>
          sendMessage('profile.saveSection', {
            profileId,
            section: 'certificates',
            inputs: items.filter((item) => item.name.trim() !== ''),
          }),
        )
      }
      action={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setItems((current) => [...current, { ...EMPTY_CERTIFICATE }]);
            action.markDirty();
          }}
        >
          {messages.profile.addCertificate}
        </Button>
      }
    >
      {items.length === 0 ? (
        <p className="text-[12px] text-jp-muted">还没有证书。没有可留空。</p>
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
              label="证书名称"
              value={item.name}
              onChange={(event) => update(index, { name: event.target.value })}
            />
            <Input
              label="颁发机构"
              value={item.issuer}
              onChange={(event) => update(index, { issuer: event.target.value })}
            />
            <Input
              label="获得时间"
              type="month"
              value={item.issueDate ?? ''}
              onChange={(event) => update(index, { issueDate: nullable(event.target.value) })}
            />
            <Input
              label="有效期至"
              type="month"
              value={item.expireDate ?? ''}
              onChange={(event) => update(index, { expireDate: nullable(event.target.value) })}
            />
            <Input
              label="分数 / 等级"
              value={item.score ?? ''}
              onChange={(event) => update(index, { score: nullable(event.target.value) })}
            />
            <Input
              label="证书编号"
              value={item.credentialId ?? ''}
              onChange={(event) => update(index, { credentialId: nullable(event.target.value) })}
            />
          </div>
        </ListCard>
      ))}
    </SectionShell>
  );
}

export function AwardsSection({
  profileId,
  awards,
  onSaved,
}: {
  profileId: string;
  awards: Award[];
  onSaved: () => void;
}) {
  const [items, setItems] = useState<AwardInput[]>(() =>
    awards.map((item) => toInput(AwardInputSchema, item)),
  );
  const action = useSaveAction(onSaved);

  useEffect(() => {
    setItems(awards.map((item) => toInput(AwardInputSchema, item)));
  }, [awards]);

  const update = (index: number, patch: Partial<AwardInput>) => {
    setItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
    action.markDirty();
  };

  return (
    <SectionShell
      title={`${messages.profile.certificates} · 奖项`}
      description="竞赛、奖学金与荣誉。请写清级别与颁发单位。"
      state={action.state}
      error={action.error}
      onSave={() =>
        void action.run(() =>
          sendMessage('profile.saveSection', {
            profileId,
            section: 'awards',
            inputs: items.filter((item) => item.name.trim() !== ''),
          }),
        )
      }
      action={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setItems((current) => [...current, { ...EMPTY_AWARD }]);
            action.markDirty();
          }}
        >
          {messages.profile.addAward}
        </Button>
      }
    >
      {items.length === 0 ? (
        <p className="text-[12px] text-jp-muted">还没有奖项。没有可留空。</p>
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
              label="奖项名称"
              value={item.name}
              onChange={(event) => update(index, { name: event.target.value })}
            />
            <Input
              label="级别"
              value={item.level}
              onChange={(event) => update(index, { level: event.target.value })}
              placeholder="国家级 / 省级 / 校级"
            />
            <Input
              label="获奖时间"
              type="month"
              value={item.date ?? ''}
              onChange={(event) => update(index, { date: nullable(event.target.value) })}
            />
          </div>
          <Textarea
            label="说明"
            rows={2}
            value={item.description ?? ''}
            onChange={(event) => update(index, { description: nullable(event.target.value) })}
          />
        </ListCard>
      ))}
    </SectionShell>
  );
}
