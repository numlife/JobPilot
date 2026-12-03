import type { CapturedField } from '@/core/profile/capture';
import {
  BackupEnvelopeSchema,
  ProfileExportSchema,
  type Profile,
  type ProfileBundle,
  type ProfileCreate,
  type ProfileMetaInput,
  type ProfileSection,
} from '@/core/profile/models';
import type { BasicInfoInput, JobIntentInput } from '@/core/profile/models';
import { AppError } from '@/core/shared/errors';
import { decryptBackup, encryptBackup } from '@/infra/crypto/backup';
import type {
  ProfileRepository,
  ProfileSearchResult,
} from '@/infra/db/repositories/profile-repository';

export type ExportFormat = 'json' | 'encrypted';

export interface ExportedFile {
  fileName: string;
  content: string;
  mimeType: string;
}

function safeFileName(value: string): string {
  return value.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-+|-+$/g, '') || 'jobpilot-profile';
}

export class ProfileService {
  constructor(private readonly repository: ProfileRepository) {}

  createCapturedProfile(name: string, fields: CapturedField[]): Promise<Profile> {
    return this.repository.createCapturedProfile(name, fields);
  }

  listProfiles(): Promise<Profile[]> {
    return this.repository.listProfiles();
  }

  getBundle(id: string): Promise<ProfileBundle> {
    return this.repository.getBundle(id);
  }

  createProfile(input: ProfileCreate): Promise<Profile> {
    return this.repository.createProfile(input);
  }

  updateProfileMeta(id: string, input: ProfileMetaInput): Promise<Profile> {
    return this.repository.updateProfileMeta(id, input);
  }

  setDefault(id: string): Promise<void> {
    return this.repository.setDefault(id);
  }

  deleteProfile(id: string): Promise<void> {
    return this.repository.deleteProfile(id);
  }

  duplicateProfile(id: string, name: string): Promise<Profile> {
    return this.repository.duplicateProfile(id, name);
  }

  saveBasics(profileId: string, input: BasicInfoInput): Promise<void> {
    return this.repository.saveBasics(profileId, input);
  }

  saveJobIntent(profileId: string, input: JobIntentInput): Promise<void> {
    return this.repository.saveJobIntent(profileId, input);
  }

  saveSection(profileId: string, section: ProfileSection, inputs: unknown[]): Promise<void> {
    return this.repository.saveSection(profileId, section, inputs);
  }

  search(query: string): Promise<ProfileSearchResult[]> {
    return this.repository.search(query);
  }

  async exportProfile(
    id: string,
    format: ExportFormat,
    passphrase?: string,
  ): Promise<ExportedFile> {
    const payload = await this.repository.exportBundle(id);
    const baseName = safeFileName(payload.bundle.profile.name);

    if (format === 'json') {
      return {
        fileName: `${baseName}.jobpilot.json`,
        content: JSON.stringify(payload, null, 2),
        mimeType: 'application/json',
      };
    }

    if (passphrase === undefined || passphrase.length < 8) {
      throw new AppError('E_INVALID_REQUEST', '加密备份需要至少 8 位口令');
    }

    const envelope = await encryptBackup(JSON.stringify(payload), passphrase);
    return {
      fileName: `${baseName}.jobpilot-backup.json`,
      content: JSON.stringify(envelope, null, 2),
      mimeType: 'application/json',
    };
  }

  async importProfile(
    content: string,
    format: ExportFormat,
    passphrase?: string,
    name?: string,
  ): Promise<Profile> {
    let json: unknown;
    try {
      json = JSON.parse(content);
    } catch {
      throw new AppError('E_IMPORT_INVALID', '文件不是合法的 JSON');
    }

    let payload: unknown = json;

    if (format === 'encrypted') {
      const envelope = BackupEnvelopeSchema.safeParse(json);
      if (!envelope.success) {
        throw new AppError('E_IMPORT_INVALID', '不是有效的 JobPilot 加密备份文件');
      }
      if (passphrase === undefined) {
        throw new AppError('E_INVALID_REQUEST', '请输入备份口令');
      }
      const plaintext = await decryptBackup(envelope.data, passphrase);
      try {
        payload = JSON.parse(plaintext);
      } catch {
        throw new AppError('E_IMPORT_INVALID', '备份内容已损坏');
      }
    }

    const parsed = ProfileExportSchema.safeParse(payload);
    if (!parsed.success) {
      throw new AppError('E_IMPORT_INVALID', '资料格式不受支持或版本不匹配', {
        details: {
          issues: parsed.error.issues.map((issue) => issue.path.join('.') || 'root'),
        },
      });
    }

    return this.repository.importBundle(parsed.data, name);
  }
}
