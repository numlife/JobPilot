import { useEffect, useState } from 'react';
import type { FieldControl, FieldDescriptor } from '@jobpilot/shared';
import { AppError } from '@/core/shared/errors';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import type { ScanReport } from '@/infra/messaging/protocol';
import { Badge } from '@/ui/components/Badge';
import { Button } from '@/ui/components/Button';
import { Card, CardHeader } from '@/ui/components/Card';
import { EmptyState } from '@/ui/components/EmptyState';
import { Input } from '@/ui/components/Input';
import { PageHeader } from '@/ui/components/PageHeader';
import { Select } from '@/ui/components/Select';
import { IconRefresh, IconSpark } from '@/ui/components/icons';

const CONTROL_LABELS: Record<FieldControl, string> = {
  text: '文本',
  textarea: '多行文本',
  select: '下拉框',
  radio: '单选',
  checkbox: '多选',
  date: '日期',
  contenteditable: '富文本',
  'custom-select': '自定义下拉',
};

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <Card className="p-4">
      <p className="text-[10px] text-jp-muted">{label}</p>
      <p className="mt-1.5 text-[20px] font-medium leading-tight text-jp-text">{value}</p>
    </Card>
  );
}

function FieldRow({ field }: { field: FieldDescriptor }) {
  const options = field.options.map((option) => option.label).filter((label) => label !== '');
  const preview = options.slice(0, 3).join(' / ');
  const extra = options.length > 3 ? ` +${options.length - 3}` : '';

  return (
    <tr className="border-t border-jp-border align-top">
      <td className="max-w-[180px] px-4 py-2.5">
        <p className="truncate font-medium text-jp-text" title={field.label}>
          {field.label}
        </p>
        {field.context === null ? null : (
          <p className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-jp-muted">
            {field.context}
          </p>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-2.5">
        <Badge tone="info">{CONTROL_LABELS[field.control]}</Badge>
      </td>
      <td className="whitespace-nowrap px-4 py-2.5">
        {field.required ? (
          <Badge tone="danger">必填</Badge>
        ) : (
          <span className="text-jp-muted">—</span>
        )}
      </td>
      <td className="max-w-[120px] px-4 py-2.5">
        <span className="truncate text-jp-muted" title={field.section ?? ''}>
          {field.section ?? '—'}
        </span>
      </td>
      <td className="max-w-[200px] px-4 py-2.5 text-jp-muted">
        {preview === '' ? (
          '—'
        ) : (
          <span title={options.join(' / ')}>
            {preview}
            {extra}
          </span>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-2.5">{field.hasValue ? '已填' : '空'}</td>
      <td className="px-4 py-2.5">
        <code className="font-mono text-[10px] text-jp-muted">{field.fieldId}</code>
      </td>
    </tr>
  );
}

export function FieldScanPage() {
  const [report, setReport] = useState<ScanReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [control, setControl] = useState('all');

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const result = await sendMessage<ScanReport | null>('scan.last', {});
      setReport(result);
    } catch (caught) {
      setError(caught instanceof AppError ? caught.message : '读取扫描结果失败');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[12px] text-jp-muted">
        {messages.common.loading}
      </div>
    );
  }

  const fields = report?.fields ?? [];
  const keyword = query.trim().toLowerCase();
  const filtered = fields.filter((field) => {
    if (control !== 'all' && field.control !== control) {
      return false;
    }
    if (keyword === '') {
      return true;
    }
    const haystack = [
      field.label,
      field.section ?? '',
      field.context ?? '',
      field.options.map((option) => option.label).join(' '),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(keyword);
  });

  const availableControls = Array.from(new Set(fields.map((field) => field.control)));

  return (
    <>
      <PageHeader
        title="字段识别结果"
        description="阶段 2 仅做字段识别；匹配与自动填写在阶段 3–4 接入。"
        actions={
          <Button
            variant="secondary"
            onClick={() => void load()}
            icon={<IconRefresh width={14} height={14} />}
          >
            {messages.common.refresh}
          </Button>
        }
      />

      {error !== null ? (
        <p
          className="mb-4 rounded-jp-control bg-red-50 px-3 py-2 text-[11px] text-jp-danger"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {report === null ? (
        <Card>
          <EmptyState
            icon={<IconSpark width={18} height={18} />}
            title="还没有扫描结果"
            description="打开任意网页，点击工具栏中的 JobPilot 图标，再点击「扫描当前页面」。"
          />
        </Card>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] text-jp-muted">
            <Badge tone="neutral">{report.page.host}</Badge>
            <span className="truncate">{report.page.title}</span>
            <span>·</span>
            <span>{new Date(report.scannedAt).toLocaleString('zh-CN')}</span>
            {report.summary.truncated ? <Badge tone="warning">已达字段上限</Badge> : null}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <StatCard label="可填字段" value={report.summary.fillable} />
            <StatCard label="扫描元素" value={report.summary.total} />
            <StatCard label="隐藏 / 禁用" value={report.summary.skippedHidden} />
            <StatCard label="危险字段" value={report.summary.skippedDangerous} />
            <StatCard label="耗时" value={`${report.summary.durationMs} ms`} />
          </div>

          <Card className="mt-4 overflow-hidden">
            <CardHeader
              title={`识别到 ${fields.length} 个可填字段`}
              description="危险字段（密码、验证码、支付）与隐藏/禁用控件不会出现在列表中。"
            />

            <div className="flex flex-col gap-3 border-b border-jp-border px-5 py-3 sm:flex-row sm:items-end">
              <div className="w-full sm:max-w-xs">
                <Input
                  label="搜索字段"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="标签、区块或选项"
                />
              </div>
              <div className="w-full sm:w-44">
                <Select
                  label="控件类型"
                  value={control}
                  options={[
                    { value: 'all', label: '全部类型' },
                    ...availableControls.map((value) => ({
                      value,
                      label: CONTROL_LABELS[value],
                    })),
                  ]}
                  onChange={setControl}
                />
              </div>
              <p className="pb-1 text-[11px] text-jp-muted sm:ml-auto">
                显示 {filtered.length} / {fields.length}
              </p>
            </div>

            {fields.length === 0 ? (
              <EmptyState
                icon={<IconSpark width={18} height={18} />}
                title="未识别到可填字段"
                description="当前页面可能没有表单，或字段全部被判定为危险/隐藏。"
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] border-collapse text-left text-[11px]">
                  <thead className="bg-jp-bg text-[10px] text-jp-muted">
                    <tr>
                      <th className="px-4 py-2 font-medium">字段</th>
                      <th className="px-4 py-2 font-medium">控件</th>
                      <th className="px-4 py-2 font-medium">必填</th>
                      <th className="px-4 py-2 font-medium">区块</th>
                      <th className="px-4 py-2 font-medium">选项</th>
                      <th className="px-4 py-2 font-medium">状态</th>
                      <th className="px-4 py-2 font-medium">字段 ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((field) => (
                      <FieldRow key={field.fieldId} field={field} />
                    ))}
                  </tbody>
                </table>
                {filtered.length === 0 ? (
                  <p className="px-5 py-8 text-center text-[11px] text-jp-muted">
                    没有匹配当前筛选条件的字段。
                  </p>
                ) : null}
              </div>
            )}
          </Card>
        </>
      )}
    </>
  );
}
