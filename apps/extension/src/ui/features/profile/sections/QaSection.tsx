import { useEffect, useState } from 'react';
import { QaPairInputSchema, type QaPair, type QaPairInput } from '@/core/profile/models';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import { Button } from '@/ui/components/Button';
import { Input } from '@/ui/components/Input';
import { Textarea } from '@/ui/components/Textarea';
import { ListCard, SectionShell } from '@/ui/features/profile/components/SectionShell';
import {
  EMPTY_QA,
  formatList,
  numberOrNull,
  parseList,
  toInput,
  useSaveAction,
} from '@/ui/features/profile/utils';

export function QaSection({
  profileId,
  qaPairs,
  onSaved,
}: {
  profileId: string;
  qaPairs: QaPair[];
  onSaved: () => void;
}) {
  const [items, setItems] = useState<QaPairInput[]>(() =>
    qaPairs.map((item) => toInput(QaPairInputSchema, item)),
  );
  const action = useSaveAction(onSaved);

  useEffect(() => {
    setItems(qaPairs.map((item) => toInput(QaPairInputSchema, item)));
  }, [qaPairs]);

  const update = (index: number, patch: Partial<QaPairInput>) => {
    setItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
    action.markDirty();
  };

  return (
    <SectionShell
      title={messages.profile.qa}
      description={messages.profile.qaHint}
      state={action.state}
      error={action.error}
      onSave={() =>
        void action.run(() =>
          sendMessage('profile.saveSection', {
            profileId,
            section: 'qaPairs',
            inputs: items.filter((item) => item.question.trim() !== ''),
          }),
        )
      }
      action={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setItems((current) => [...current, { ...EMPTY_QA }]);
            action.markDirty();
          }}
        >
          {messages.profile.addQa}
        </Button>
      }
    >
      {items.length === 0 ? (
        <p className="text-[12px] text-jp-muted">
          还没有问答。可以先记录「自我评价」「为什么选择我们」等高频问题。
        </p>
      ) : null}

      {items.map((item, index) => (
        <ListCard
          key={index}
          index={index}
          title={item.question}
          onRemove={() => {
            setItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
            action.markDirty();
          }}
        >
          <Input
            label="问题"
            value={item.question}
            onChange={(event) => update(index, { question: event.target.value })}
          />
          <Textarea
            label="参考答案"
            rows={4}
            value={item.answer}
            onChange={(event) => update(index, { answer: event.target.value })}
            hint="以真实经历为依据；后续生成时会作为证据。"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="标签"
              value={formatList(item.tags)}
              onChange={(event) => update(index, { tags: parseList(event.target.value) })}
              hint="用逗号分隔。"
            />
            <Input
              label="字数上限"
              type="number"
              min={1}
              max={5000}
              value={item.maxChars === null ? '' : String(item.maxChars)}
              onChange={(event) => update(index, { maxChars: numberOrNull(event.target.value) })}
              hint="网申页面常见 100 / 300 / 500 字。"
            />
          </div>
        </ListCard>
      ))}
    </SectionShell>
  );
}
