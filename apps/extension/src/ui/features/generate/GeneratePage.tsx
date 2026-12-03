import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { GenerationFlag } from '@jobpilot/shared';
import type { AppSettings } from '@/core/settings/schema';
import { AppError } from '@/core/shared/errors';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import type { SecurityStatusResult } from '@/infra/messaging/protocol';
import { Badge } from '@/ui/components/Badge';
import { Button } from '@/ui/components/Button';
import { Card, CardHeader } from '@/ui/components/Card';
import { EmptyState } from '@/ui/components/EmptyState';
import { Input } from '@/ui/components/Input';
import { PageHeader } from '@/ui/components/PageHeader';
import { Select } from '@/ui/components/Select';
import { Textarea } from '@/ui/components/Textarea';
import { IconCheck, IconSpark } from '@/ui/components/icons';

type Task = keyof typeof messages.generate.tasks;
type Tone = keyof typeof messages.generate.tones;

interface GenerateResult {
  text: string;
  flags: GenerationFlag[];
  confidence: number;
  usedEvidenceIds: string[];
  evidenceCount: number;
  model: string;
}

const TASK_VALUES: Task[] = [
  'self_evaluation',
  'motivation',
  'project_intro',
  'research_intro',
  'job_question_answer',
  'cover_letter_snippet',
];

export function GeneratePage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [security, setSecurity] = useState<SecurityStatusResult | null>(null);
  const [task, setTask] = useState<Task>('self_evaluation');
  const [question, setQuestion] = useState('请用 300 字介绍你的项目经历与个人优势');
  const [maxChars, setMaxChars] = useState('300');
  const [tone, setTone] = useState<Tone>('professional');
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const [loaded, status] = await Promise.all([
          sendMessage<AppSettings>('settings.get', {}),
          sendMessage<SecurityStatusResult>('security.status', {}),
        ]);
        setSettings(loaded);
        setSecurity(status);
      } catch {
        setSettings(null);
      }
    })();
  }, []);

  const aiEnabled = settings?.ai.enabled === true;
  const unlocked = security?.unlocked === true;

  async function run() {
    if (question.trim() === '') {
      setError(messages.generate.questionRequired);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    setCopied(false);
    try {
      const next = await sendMessage<GenerateResult>(
        'generate.run',
        {
          task,
          question: question.trim(),
          maxChars: Math.min(5000, Math.max(1, Number(maxChars) || 300)),
          tone,
        },
        60000,
      );
      setResult(next);
      setText(next.text);
    } catch (caught) {
      setError(caught instanceof AppError ? caught.message : messages.generate.runFailed);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function saveToQa() {
    if (result === null) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await sendMessage('generate.saveQa', {
        question: question.trim().slice(0, 500),
        answer: text,
        maxChars: Number(maxChars) || null,
      });
      setNotice(messages.generate.saved);
    } catch (caught) {
      setError(caught instanceof AppError ? caught.message : messages.generate.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={messages.generate.title} description={messages.generate.description} />

      {!aiEnabled ? (
        <Card className="mb-4 border-amber-100 bg-amber-50/60 p-4">
          <p className="text-[12px] font-medium text-amber-700">{messages.generate.disabled}</p>
          <p className="mt-1 text-[11px] text-amber-700/80">{messages.generate.disabledHint}</p>
          <Link to="/settings" className="mt-2 inline-block">
            <Button size="sm" variant="secondary">
              {messages.generate.goSettings}
            </Button>
          </Link>
        </Card>
      ) : null}

      {aiEnabled && !unlocked ? (
        <Card className="mb-4 border-amber-100 bg-amber-50/60 p-4">
          <p className="text-[12px] font-medium text-amber-700">{messages.match.lockedTitle}</p>
          <Link to="/profile" className="mt-2 inline-block">
            <Button size="sm" variant="secondary">
              {messages.match.goUnlock}
            </Button>
          </Link>
        </Card>
      ) : null}

      {error === null ? null : (
        <Card className="mb-4 border-red-100 bg-red-50/60 p-4">
          <p className="text-[12px] text-jp-danger" role="alert">
            {error}
          </p>
        </Card>
      )}
      {notice === null ? null : (
        <Card className="mb-4 border-emerald-100 bg-emerald-50/60 p-4">
          <p className="text-[12px] text-jp-success">{notice}</p>
        </Card>
      )}

      <Card className="mb-4">
        <CardHeader title={messages.generate.title} />
        <div className="space-y-4 px-5 py-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Select
              label={messages.generate.task}
              value={task}
              options={TASK_VALUES.map((value) => ({
                value,
                label: messages.generate.tasks[value],
              }))}
              onChange={(value) => setTask(value as Task)}
            />
            <Input
              label={messages.generate.maxChars}
              type="number"
              min={1}
              max={5000}
              step={50}
              value={maxChars}
              onChange={(event) => setMaxChars(event.target.value)}
            />
            <Select
              label={messages.generate.tone}
              value={tone}
              options={(Object.keys(messages.generate.tones) as Tone[]).map((value) => ({
                value,
                label: messages.generate.tones[value],
              }))}
              onChange={(value) => setTone(value as Tone)}
            />
          </div>
          <Textarea
            label={messages.generate.question}
            rows={3}
            placeholder={messages.generate.questionPlaceholder}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10px] text-jp-muted">
              {messages.generate.model}：{settings?.ai.model ?? '—'}
            </p>
            <Button
              onClick={() => void run()}
              loading={busy}
              disabled={!aiEnabled || !unlocked}
              icon={<IconSpark width={14} height={14} />}
            >
              {busy ? messages.generate.running : messages.generate.run}
            </Button>
          </div>
        </div>
      </Card>

      {result === null ? (
        <Card>
          <EmptyState
            title={messages.generate.emptyTitle}
            description={messages.generate.emptyDescription}
            icon={<IconSpark width={20} height={20} />}
          />
        </Card>
      ) : (
        <Card>
          <CardHeader
            title={messages.generate.resultTitle}
            description={`${messages.generate.evidenceCount} ${result.evidenceCount} · ${text.length} 字`}
            action={
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={() => void copy()}>
                  {copied ? messages.generate.copied : messages.generate.copy}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void saveToQa()}
                  loading={saving}
                  disabled={text.trim() === ''}
                  icon={<IconCheck width={14} height={14} />}
                >
                  {saving ? messages.generate.saving : messages.generate.saveQa}
                </Button>
              </div>
            }
          />
          <div className="space-y-3 px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="warning">{messages.generate.needsReview}</Badge>
              {result.flags
                .filter((flag) => flag !== 'NEEDS_REVIEW')
                .map((flag) => (
                  <Badge key={flag} tone="neutral">
                    {messages.generate.flags[flag]}
                  </Badge>
                ))}
              <span className="text-[10px] text-jp-muted">
                {messages.match.confidence} {Math.round(result.confidence * 100)}%
              </span>
            </div>
            <Textarea
              label={messages.generate.resultTitle}
              rows={10}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <p className="text-[10px] text-jp-muted">
              {messages.generate.needsReview} · {result.model}
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}
