import { useEffect, useState } from 'react';
import { ProjectInputSchema, type Project, type ProjectInput } from '@/core/profile/models';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import { Button } from '@/ui/components/Button';
import { Input } from '@/ui/components/Input';
import { Textarea } from '@/ui/components/Textarea';
import { ListCard, SectionShell } from '@/ui/features/profile/components/SectionShell';
import {
  EMPTY_PROJECT,
  formatList,
  nullable,
  parseList,
  toInput,
  useSaveAction,
} from '@/ui/features/profile/utils';

export function ProjectSection({
  profileId,
  projects,
  onSaved,
}: {
  profileId: string;
  projects: Project[];
  onSaved: () => void;
}) {
  const [items, setItems] = useState<ProjectInput[]>(() =>
    projects.map((item) => toInput(ProjectInputSchema, item)),
  );
  const action = useSaveAction(onSaved);

  useEffect(() => {
    setItems(projects.map((item) => toInput(ProjectInputSchema, item)));
  }, [projects]);

  const update = (index: number, patch: Partial<ProjectInput>) => {
    setItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
    action.markDirty();
  };

  return (
    <SectionShell
      title={messages.profile.projects}
      description={messages.profile.projectsHint}
      state={action.state}
      error={action.error}
      onSave={() =>
        void action.run(() =>
          sendMessage('profile.saveSection', {
            profileId,
            section: 'projects',
            inputs: items.filter((item) => item.name.trim() !== ''),
          }),
        )
      }
      action={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setItems((current) => [...current, { ...EMPTY_PROJECT }]);
            action.markDirty();
          }}
        >
          {messages.profile.addProject}
        </Button>
      }
    >
      {items.length === 0 ? (
        <p className="text-[12px] text-jp-muted">
          还没有项目经历。课程项目、开源贡献与科研工作都可以填写。
        </p>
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
              label="项目名称"
              value={item.name}
              onChange={(event) => update(index, { name: event.target.value })}
            />
            <Input
              label="担任角色"
              value={item.role}
              onChange={(event) => update(index, { role: event.target.value })}
              placeholder="后端负责人 / 核心开发"
            />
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

          <Textarea
            label="项目背景"
            rows={3}
            value={item.background ?? ''}
            onChange={(event) => update(index, { background: nullable(event.target.value) })}
            hint="为什么做、解决什么问题、规模多大。"
          />
          <Input
            label="我的职责"
            value={formatList(item.responsibilities)}
            onChange={(event) => update(index, { responsibilities: parseList(event.target.value) })}
            hint="用逗号分隔，每条一个动作。"
          />
          <Input
            label="项目成果"
            value={formatList(item.achievements)}
            onChange={(event) => update(index, { achievements: parseList(event.target.value) })}
            hint="用逗号分隔，只写可验证的结果。"
          />
          <Input
            label="技术栈"
            value={formatList(item.techStack)}
            onChange={(event) => update(index, { techStack: parseList(event.target.value) })}
          />
          <Input
            label="相关链接"
            value={formatList(item.links)}
            onChange={(event) => update(index, { links: parseList(event.target.value) })}
            hint="用逗号分隔；需包含 https://。"
          />
        </ListCard>
      ))}
    </SectionShell>
  );
}
