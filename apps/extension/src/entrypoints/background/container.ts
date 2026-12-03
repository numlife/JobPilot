import { ProfileRepository } from '@/infra/db/repositories/profile-repository';
import { HistoryRepository } from '@/infra/db/repositories/history-repository';
import { LearningRepository } from '@/infra/db/repositories/learning-repository';
import { openDatabase } from '@/infra/db/database';
import { Keyring } from '@/infra/crypto/keyring';
import { createBrowserLocalStore, createBrowserSessionStore } from '@/infra/crypto/stores';
import { readSettings } from '@/infra/settings/repository';
import { CaptureService } from '@/application/capture-service';
import { ProfileService } from '@/application/profile-service';
import { SecurityService } from '@/application/security-service';
import { FillService } from './fill-service';
import { GenerateService } from './generate-service';
import { HistoryService } from './history-service';
import { PermissionsService } from './permissions-service';
import { MatchService } from './match-service';
import { ScanService } from './scan-service';

export interface AppServices {
  capture: CaptureService;
  profiles: ProfileService;
  security: SecurityService;
  scanner: ScanService;
  matches: MatchService;
  filler: FillService;
  history: HistoryService;
  permissions: PermissionsService;
  generator: GenerateService;
}

/**
 * Background 的组合根：唯一允许实例化数据库与密钥环的地方。
 */
export function createServices(): AppServices {
  const db = openDatabase();
  const keyring = new Keyring(createBrowserLocalStore(), createBrowserSessionStore());
  const repository = new ProfileRepository(db, keyring);
  const history = new HistoryRepository(db);
  const learning = new LearningRepository(db);

  const security = new SecurityService(keyring, db, async () => {
    const settings = await readSettings();
    return settings.security.autoLockMinutes;
  });

  const profiles = new ProfileService(repository);
  const scanner = new ScanService();

  return {
    capture: new CaptureService(security),
    profiles,
    security,
    scanner,
    matches: new MatchService(profiles, scanner, security, learning),
    filler: new FillService(history, learning),
    history: new HistoryService(history, learning),
    permissions: new PermissionsService(),
    generator: new GenerateService(profiles, security),
  };
}
