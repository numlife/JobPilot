import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CapturePreviewSchema,
  CaptureSaveSchema,
  type CapturedField,
} from '@/core/profile/capture';
import { CaptureConceptPicker } from './CaptureConceptPicker';
import { ProfileBundleSchema, type Profile } from '@/core/profile/models';
import { AppError } from '@/core/shared/errors';
import { sendMessage } from '@/infra/messaging/client';
import { Button } from '@/ui/components/Button';
import { Card } from '@/ui/components/Card';
import { Input } from '@/ui/components/Input';
import { PageHeader } from '@/ui/components/PageHeader';
import { Textarea } from '@/ui/components/Textarea';

interface CaptureRow extends CapturedField {
  selected: boolean;
}

export function CapturePage() {
  const [params] = useSearchParams();
  const profileId = params.get('profileId');
  const rawTabId = Number(params.get('tabId'));
  const tabId = Number.isSafeInteger(rawTabId) && rawTabId > 0 ? rawTabId : undefined;
  const [rows, setRows] = useState<CaptureRow[]>([]);
  const [name, setName] = useState('网页采集简历');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(profileId !== null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saved, setSaved] = useState<Profile | null>(null);
  const pending = useRef(false);

  useEffect(() => {
    if (profileId === null) return;
    let active = true;
    void (async () => {
      try {
        const raw = await sendMessage<unknown>('profile.get', { id: profileId });
        const bundle = ProfileBundleSchema.parse(raw);
        if (!active) return;
        setRows((bundle.capturedFields ?? []).map((field) => ({ ...field, selected: true })));
        setName(`${bundle.profile.name.slice(0, 70)}（副本）`);
      } catch (caught) {
        if (active)
          setError(
            caught instanceof AppError ? caught.message : '读取采集资料失败，请返回简历版本重试',
          );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [profileId]);

  function update(id: string, patch: Partial<CaptureRow>): void {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    setSaved(null);
  }

  async function scan(): Promise<void> {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    setSaved(null);
    try {
      if (tabId === undefined)
        throw new AppError('E_NO_ACTIVE_TAB', '请回到已填写简历的网页，点击插件中的“采集已填简历”');
      const raw = await sendMessage<unknown>('capture.scan', { tabId }, 15_000);
      const preview = CapturePreviewSchema.parse(raw);
      setRows((current) => {
        const additions = preview.fields.filter(
          (field) =>
            !current.some(
              (row) =>
                row.label === field.label &&
                row.section === field.section &&
                row.value === field.value,
            ),
        );
        return [...current, ...additions.map((field) => ({ ...field, selected: true }))];
      });
      setNotice(
        `本次读取 ${preview.fields.length} 项。${
          preview.omitted > 0 || preview.summary.truncated
            ? '部分内容超过采集上限，未被读取，请分批采集。'
            : ''
        }请逐项核对归类和内容。`,
      );
    } catch (caught) {
      setError(caught instanceof AppError ? caught.message : '采集结果无法读取，请重试');
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  async function save(): Promise<void> {
    if (pending.current) return;
    const input = CaptureSaveSchema.safeParse({
      name,
      fields: rows.filter((row) => row.selected).map(({ selected: _selected, ...field }) => field),
    });
    if (!input.success) {
      setError(input.error.issues[0]?.message ?? '请检查采集内容');
      return;
    }
    pending.current = true;
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const profile = await sendMessage<Profile>('capture.save', input.data, 15_000);
      setSaved(profile);
      setNotice(`已保存为“${profile.name}”，仅保存在本机。可在简历版本页设为默认资料。`);
    } catch (caught) {
      setError(caught instanceof AppError ? caught.message : '保存失败，请重试');
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  if (loading)
    return (
      <p className="text-jp-muted" role="status">
        正在读取采集资料…
      </p>
    );

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title="采集已填简历"
        description="读取已填写的网页表单，核对后保存为可复用的简历版本。"
      />
      <Card className="space-y-3 p-5">
        <p className="text-sm text-jp-muted">
          仅采集当前已渲染的表单内容，不读取密码、验证码或支付信息。多步骤网申可在原网页切换步骤后继续采集；关闭此页前请保存。
          采集原文不发送给 AI。未归类的内容仅保存，选择资料字段后才能跨网站匹配。
        </p>
        <Input
          label="简历版本名称"
          value={name}
          maxLength={80}
          disabled={busy}
          onChange={(event) => {
            setName(event.target.value);
            setSaved(null);
          }}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            loading={busy}
            disabled={tabId === undefined}
            onClick={() => void scan()}
          >
            {rows.length === 0 ? '扫描已填写内容' : '继续采集当前步骤'}
          </Button>
          <Button
            loading={busy}
            disabled={saved !== null || !rows.some((row) => row.selected)}
            onClick={() => void save()}
          >
            确认并保存为新版本
          </Button>
          <Link to="/resume" className="text-sm text-jp-primary">
            查看简历版本 / 设为默认
          </Link>
        </div>
        {tabId === undefined && profileId === null ? (
          <p className="text-sm text-jp-muted">请从简历网页点击插件的“采集已填简历”入口。</p>
        ) : null}
      </Card>
      {error === null ? null : (
        <p role="alert" className="text-sm text-jp-danger">
          {error}
        </p>
      )}
      {notice === null ? null : (
        <p role="status" className="text-sm text-jp-muted">
          {notice}
        </p>
      )}
      {saved === null ? null : (
        <Card className="p-5 text-sm text-jp-success">
          保存成功。前往其他公司的网申网页，点击插件“扫描并匹配”，核对填写预览后执行填写。
        </Card>
      )}
      {rows.length === 0 ? (
        <Card className="p-8 text-center text-sm text-jp-muted">
          暂无采集内容。请打开已填写的简历编辑表单并点击扫描；纯文本预览页暂不支持。
        </Card>
      ) : (
        <>
          <p className="text-sm text-jp-muted">
            已选择 {rows.filter((row) => row.selected).length} / {rows.length}{' '}
            项。多段经历请保留不同条目，后续在填写预览中选择对应候选。
          </p>
          {rows.map((row, position) => (
            <Card key={row.id} className="space-y-3 p-5">
              <label className="flex items-center gap-2 text-sm text-jp-text">
                <input
                  type="checkbox"
                  checked={row.selected}
                  disabled={busy}
                  onChange={(event) => update(row.id, { selected: event.target.checked })}
                />
                保存第 {position + 1} 项：{row.section ?? '未分区'} › {row.label}
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="网页字段名称"
                  value={row.label}
                  maxLength={200}
                  disabled={busy}
                  onChange={(event) => update(row.id, { label: event.target.value })}
                />
                <CaptureConceptPicker
                  value={row.concept}
                  disabled={busy}
                  onChange={(concept) => update(row.id, { concept })}
                />
              </div>
              <Textarea
                label="已填写内容"
                value={row.value}
                maxLength={5000}
                disabled={busy}
                onChange={(event) => update(row.id, { value: event.target.value })}
              />
            </Card>
          ))}
        </>
      )}
    </div>
  );
}
