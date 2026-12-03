import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { computeCompleteness } from '@/core/profile/completeness';
import type { Profile, ProfileBundle } from '@/core/profile/models';
import { AppError } from '@/core/shared/errors';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import { Badge } from '@/ui/components/Badge';
import { Button } from '@/ui/components/Button';
import { Card, CardHeader } from '@/ui/components/Card';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { EmptyState } from '@/ui/components/EmptyState';
import { Input } from '@/ui/components/Input';
import { Modal } from '@/ui/components/Modal';
import { PageHeader } from '@/ui/components/PageHeader';
import { IconLock, IconUser } from '@/ui/components/icons';
import { cn } from '@/ui/lib/cn';
import type { SecurityApi } from '@/ui/features/profile/SecurityGate';
import { DataTransferCard } from '@/ui/features/profile/DataTransferCard';
import { BasicsSection } from '@/ui/features/profile/sections/BasicsSection';
import {
  AwardsSection,
  CertificatesSection,
} from '@/ui/features/profile/sections/CredentialsSection';
import { EducationSection } from '@/ui/features/profile/sections/EducationSection';
import { JobIntentSection } from '@/ui/features/profile/sections/JobIntentSection';
import { ProjectSection } from '@/ui/features/profile/sections/ProjectSection';
import { QaSection } from '@/ui/features/profile/sections/QaSection';
import { SkillsSection } from '@/ui/features/profile/sections/SkillsSection';
import { WorkSection } from '@/ui/features/profile/sections/WorkSection';
import { nullable } from '@/ui/features/profile/utils';

type DialogKind = 'create' | 'duplicate' | 'delete' | 'change' | 'reset' | null;
type MetaState = 'idle' | 'saving' | 'saved' | 'error';

function messageOf(caught: unknown, fallback: string): string {
  return caught instanceof AppError ? caught.message : fallback;
}

export function ProfilePage({ security }: { security: SecurityApi }) {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bundle, setBundle] = useState<ProfileBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [metaName, setMetaName] = useState('');
  const [metaRole, setMetaRole] = useState('');
  const [metaState, setMetaState] = useState<MetaState>('idle');

  const [dialog, setDialog] = useState<DialogKind>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [formName, setFormName] = useState('我的简历');
  const [formRole, setFormRole] = useState('');
  const [currentPassphrase, setCurrentPassphrase] = useState('');
  const [nextPassphrase, setNextPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');

  function handleError(caught: unknown) {
    if (caught instanceof AppError && caught.code === 'E_CRYPTO_LOCKED') {
      security.onLocked();
      return;
    }
    setError(messageOf(caught, '操作失败'));
  }

  async function load(preferredId?: string) {
    const isFirstLoad = bundle === null;
    if (isFirstLoad) {
      setLoading(true);
    }
    setError(null);
    try {
      const list = await sendMessage<Profile[]>('profile.list', {});
      setProfiles(list);

      const preferred =
        preferredId ??
        (selectedId !== null && list.some((item) => item.id === selectedId)
          ? selectedId
          : undefined);
      const nextId =
        preferred ?? list.find((item) => item.isDefault === 1)?.id ?? list[0]?.id ?? null;

      setSelectedId(nextId);
      if (nextId === null) {
        setBundle(null);
      } else {
        const nextBundle = await sendMessage<ProfileBundle>('profile.get', { id: nextId });
        setBundle(nextBundle);
      }
    } catch (caught) {
      handleError(caught);
    } finally {
      if (isFirstLoad) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    void load();
    // 仅在首次进入时加载；后续刷新由显式调用触发。
  }, []);

  useEffect(() => {
    if (bundle !== null) {
      setMetaName(bundle.profile.name);
      setMetaRole(bundle.profile.targetRole ?? '');
    }
  }, [bundle]);

  const reload = () => {
    void load(bundle?.profile.id);
  };

  function closeDialog() {
    setDialog(null);
    setDialogError(null);
    setCurrentPassphrase('');
    setNextPassphrase('');
    setConfirmPassphrase('');
  }

  function openCreate() {
    setFormName('我的简历');
    setFormRole('');
    setDialogError(null);
    setDialog('create');
  }

  function openDuplicate() {
    if (bundle === null) {
      return;
    }
    setFormName(`${bundle.profile.name}-副本`);
    setFormRole(bundle.profile.targetRole ?? '');
    setDialogError(null);
    setDialog('duplicate');
  }

  async function submitCreateOrDuplicate() {
    if (formName.trim() === '') {
      setDialogError('请填写版本名称');
      return;
    }
    setDialogBusy(true);
    setDialogError(null);
    try {
      if (dialog === 'create') {
        const created = await sendMessage<Profile>('profile.create', {
          name: formName.trim(),
          targetRole: nullable(formRole),
        });
        closeDialog();
        await load(created.id);
      } else if (dialog === 'duplicate' && bundle !== null) {
        const created = await sendMessage<Profile>('profile.duplicate', {
          id: bundle.profile.id,
          name: formName.trim(),
        });
        closeDialog();
        await load(created.id);
      }
    } catch (caught) {
      setDialogError(messageOf(caught, '创建失败'));
    } finally {
      setDialogBusy(false);
    }
  }

  async function submitDelete() {
    if (bundle === null) {
      return;
    }
    setDialogBusy(true);
    try {
      await sendMessage('profile.delete', { id: bundle.profile.id });
      closeDialog();
      await load();
    } catch (caught) {
      closeDialog();
      handleError(caught);
    } finally {
      setDialogBusy(false);
    }
  }

  async function submitMeta() {
    if (bundle === null) {
      return;
    }
    if (metaName.trim() === '') {
      setMetaState('error');
      setError('版本名称不能为空');
      return;
    }
    setMetaState('saving');
    setError(null);
    try {
      await sendMessage('profile.update', {
        id: bundle.profile.id,
        name: metaName.trim(),
        targetRole: nullable(metaRole),
      });
      await load(bundle.profile.id);
      setMetaState('saved');
    } catch (caught) {
      setMetaState('error');
      handleError(caught);
    }
  }

  async function submitChangePassphrase() {
    setDialogError(null);
    if (nextPassphrase.length < 8) {
      setDialogError(messages.security.passphraseHint);
      return;
    }
    if (nextPassphrase !== confirmPassphrase) {
      setDialogError(messages.security.mismatch);
      return;
    }
    setDialogBusy(true);
    try {
      await sendMessage('security.changePassphrase', {
        current: currentPassphrase,
        next: nextPassphrase,
      });
      closeDialog();
      setError(messages.security.changed);
    } catch (caught) {
      setDialogError(messageOf(caught, '修改失败'));
    } finally {
      setDialogBusy(false);
    }
  }

  async function submitReset() {
    setDialogBusy(true);
    try {
      await sendMessage('security.reset', { confirm: 'DELETE' });
      closeDialog();
      await security.refresh();
    } catch (caught) {
      closeDialog();
      handleError(caught);
    } finally {
      setDialogBusy(false);
    }
  }

  const completeness = bundle === null ? null : computeCompleteness(bundle);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-[12px] text-jp-muted">
        {messages.profile.loading}
      </div>
    );
  }

  if (profiles.length === 0) {
    return (
      <>
        <PageHeader
          title={messages.profile.title}
          description={messages.profile.description}
          actions={
            <Button
              variant="secondary"
              onClick={() => void security.lock()}
              icon={<IconLock width={14} height={14} />}
            >
              {messages.security.lock}
            </Button>
          }
        />
        <Card className="mx-auto max-w-xl p-7">
          <h2 className="text-[16px] font-medium text-jp-text">{messages.profile.createTitle}</h2>
          <p className="mt-1 text-[11px] leading-relaxed text-jp-muted">
            {messages.profile.createDescription}
          </p>
          <div className="mt-5 space-y-3">
            <Input
              label={messages.profile.name}
              value={formName}
              onChange={(event) => setFormName(event.target.value)}
              placeholder="后端开发-2027 届"
              autoFocus
            />
            <Input
              label={messages.profile.targetRole}
              value={formRole}
              onChange={(event) => setFormRole(event.target.value)}
              placeholder="后端开发工程师"
            />
            {error !== null ? (
              <p className="text-[11px] text-jp-danger" role="alert">
                {error}
              </p>
            ) : null}
            <Button
              loading={dialogBusy}
              onClick={() => {
                setDialogBusy(true);
                void sendMessage('profile.create', {
                  name: formName.trim() === '' ? '我的简历' : formName.trim(),
                  targetRole: nullable(formRole),
                })
                  .then(() => load())
                  .catch((caught: unknown) => setError(messageOf(caught, '创建失败')))
                  .finally(() => setDialogBusy(false));
              }}
            >
              {messages.profile.create}
            </Button>
          </div>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={messages.profile.title}
        description={messages.profile.description}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => void security.lock()}
              icon={<IconLock width={14} height={14} />}
            >
              {messages.security.lock}
            </Button>
            <Button onClick={openCreate}>{messages.profile.newVersion}</Button>
          </div>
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

      <div className="flex flex-col gap-4 lg:flex-row">
        <aside className="w-full shrink-0 lg:w-56">
          <Card className="space-y-0.5 p-2">
            {profiles.map((profile) => (
              <button
                key={profile.id}
                type="button"
                onClick={() => void load(profile.id)}
                className={cn(
                  'w-full rounded-jp-control px-3 py-2 text-left transition-colors',
                  profile.id === selectedId ? 'bg-jp-primary-soft' : 'hover:bg-jp-bg',
                )}
              >
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[12px] font-medium text-jp-text">
                    {profile.name}
                  </span>
                  {profile.isDefault === 1 ? (
                    <Badge tone="info" className="shrink-0">
                      {messages.profile.defaultBadge}
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-0.5 truncate text-[10px] text-jp-muted">
                  {profile.targetRole ?? '未设置目标岗位'}
                </p>
              </button>
            ))}
          </Card>
        </aside>

        <div className="min-w-0 flex-1 space-y-4">
          {bundle === null ? (
            <Card>
              <EmptyState
                icon={<IconUser width={18} height={18} />}
                title={messages.profile.selectHint}
                description={messages.profile.emptyList}
              />
            </Card>
          ) : (
            <>
              <Card>
                <CardHeader
                  title="版本信息"
                  description={messages.profile.localOnly}
                  action={
                    <div className="flex items-center gap-1">
                      {bundle.profile.isDefault !== 1 ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            void sendMessage('profile.setDefault', {
                              id: bundle.profile.id,
                            })
                              .then(() => load(bundle.profile.id))
                              .catch(handleError);
                          }}
                        >
                          {messages.profile.setDefault}
                        </Button>
                      ) : null}
                      <Button variant="ghost" size="sm" onClick={openDuplicate}>
                        {messages.profile.duplicate}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-jp-danger"
                        onClick={() => {
                          setDialogError(null);
                          setDialog('delete');
                        }}
                      >
                        {messages.profile.remove}
                      </Button>
                    </div>
                  }
                />

                <div className="grid grid-cols-1 gap-3 px-5 py-4 sm:grid-cols-2">
                  <Input
                    label={messages.profile.name}
                    value={metaName}
                    onChange={(event) => {
                      setMetaName(event.target.value);
                      setMetaState('idle');
                    }}
                  />
                  <Input
                    label={messages.profile.targetRole}
                    value={metaRole}
                    onChange={(event) => {
                      setMetaRole(event.target.value);
                      setMetaState('idle');
                    }}
                  />
                </div>
                <div className="flex items-center justify-end gap-2 border-t border-jp-border px-5 py-3">
                  {metaState === 'saved' ? (
                    <span className="text-[11px] text-jp-success">
                      {messages.profile.metaSaved}
                    </span>
                  ) : null}
                  <Button
                    size="sm"
                    onClick={() => void submitMeta()}
                    loading={metaState === 'saving'}
                  >
                    {messages.profile.saveSection}
                  </Button>
                </div>
              </Card>

              {completeness !== null ? (
                <Card className="p-5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium text-jp-text">
                      {messages.profile.completeness}
                    </span>
                    <span className="text-jp-primary">{completeness.score}%</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-jp-primary transition-[width]"
                      style={{ width: `${completeness.score}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-jp-muted">
                    {completeness.missing.length === 0
                      ? messages.profile.allComplete
                      : `${messages.profile.missing}${completeness.missing.join('、')}`}
                  </p>
                </Card>
              ) : null}

              {(bundle.capturedFields?.length ?? 0) > 0 ? (
                <Card className="p-5">
                  <p className="text-sm text-jp-text">
                    此版本包含 {bundle.capturedFields?.length}{' '}
                    项网页采集资料，已加入匹配依据。下方表单用于补充手动资料。
                  </p>
                  <Link
                    className="text-sm text-jp-primary"
                    to={`/capture?profileId=${bundle.profile.id}`}
                  >
                    查看采集内容 / 修改并保存新版本
                  </Link>
                </Card>
              ) : null}
              <BasicsSection
                profileId={bundle.profile.id}
                basics={bundle.basics}
                onSaved={reload}
              />
              <EducationSection
                profileId={bundle.profile.id}
                educations={bundle.educations}
                onSaved={reload}
              />
              <WorkSection
                profileId={bundle.profile.id}
                workExperiences={bundle.workExperiences}
                onSaved={reload}
              />
              <ProjectSection
                profileId={bundle.profile.id}
                projects={bundle.projects}
                onSaved={reload}
              />
              <SkillsSection
                profileId={bundle.profile.id}
                skills={bundle.skills}
                onSaved={reload}
              />
              <CertificatesSection
                profileId={bundle.profile.id}
                certificates={bundle.certificates}
                onSaved={reload}
              />
              <AwardsSection
                profileId={bundle.profile.id}
                awards={bundle.awards}
                onSaved={reload}
              />
              <JobIntentSection
                profileId={bundle.profile.id}
                jobIntent={bundle.jobIntent}
                onSaved={reload}
              />
              <QaSection profileId={bundle.profile.id} qaPairs={bundle.qaPairs} onSaved={reload} />

              <DataTransferCard
                profileId={bundle.profile.id}
                profileName={bundle.profile.name}
                onImported={() => void load()}
              />

              <Card>
                <CardHeader
                  title={messages.profile.securityTitle}
                  description={messages.profile.securityHint}
                />
                <div className="flex flex-wrap gap-2 px-5 py-4">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setCurrentPassphrase('');
                      setNextPassphrase('');
                      setConfirmPassphrase('');
                      setDialogError(null);
                      setDialog('change');
                    }}
                  >
                    {messages.profile.changePassphrase}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      setDialogError(null);
                      setDialog('reset');
                    }}
                  >
                    {messages.profile.resetData}
                  </Button>
                </div>
              </Card>
            </>
          )}
        </div>
      </div>

      <Modal
        open={dialog === 'create' || dialog === 'duplicate'}
        title={
          dialog === 'create'
            ? messages.profile.createDialogTitle
            : messages.profile.duplicateDialogTitle
        }
        onClose={closeDialog}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={closeDialog}>
              取消
            </Button>
            <Button size="sm" loading={dialogBusy} onClick={() => void submitCreateOrDuplicate()}>
              {dialog === 'create' ? messages.profile.create : messages.profile.duplicate}
            </Button>
          </>
        }
      >
        <Input
          label={messages.profile.name}
          value={formName}
          onChange={(event) => setFormName(event.target.value)}
          autoFocus
        />
        <Input
          label={messages.profile.targetRole}
          value={formRole}
          onChange={(event) => setFormRole(event.target.value)}
        />
        {dialogError !== null ? (
          <p className="text-[11px] text-jp-danger" role="alert">
            {dialogError}
          </p>
        ) : null}
      </Modal>

      <Modal
        open={dialog === 'change'}
        title={messages.security.changeTitle}
        description="修改后旧口令立即失效。"
        onClose={closeDialog}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={closeDialog}>
              取消
            </Button>
            <Button size="sm" loading={dialogBusy} onClick={() => void submitChangePassphrase()}>
              {messages.security.change}
            </Button>
          </>
        }
      >
        <Input
          label={messages.security.currentPassphrase}
          type="password"
          value={currentPassphrase}
          onChange={(event) => setCurrentPassphrase(event.target.value)}
          autoComplete="current-password"
          autoFocus
        />
        <Input
          label={messages.security.nextPassphrase}
          type="password"
          value={nextPassphrase}
          onChange={(event) => setNextPassphrase(event.target.value)}
          autoComplete="new-password"
        />
        <Input
          label={messages.security.confirmPassphrase}
          type="password"
          value={confirmPassphrase}
          onChange={(event) => setConfirmPassphrase(event.target.value)}
          autoComplete="new-password"
        />
        {dialogError !== null ? (
          <p className="text-[11px] text-jp-danger" role="alert">
            {dialogError}
          </p>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={dialog === 'delete'}
        title={messages.profile.deleteTitle}
        description={messages.profile.deleteDescription}
        confirmLabel={messages.profile.deleteConfirm}
        busy={dialogBusy}
        onConfirm={() => void submitDelete()}
        onClose={closeDialog}
      />

      <ConfirmDialog
        open={dialog === 'reset'}
        title={messages.security.resetTitle}
        description={messages.security.resetDescription}
        confirmLabel={messages.security.reset}
        requireText="DELETE"
        busy={dialogBusy}
        onConfirm={() => void submitReset()}
        onClose={closeDialog}
      />
    </>
  );
}
