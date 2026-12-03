import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = resolve('apps/extension/src');

const RULES = [
  {
    dir: 'core',
    forbidden: [
      { pattern: /from\s+['"]wxt(\/|['"])/, reason: 'core 不得依赖 wxt' },
      { pattern: /from\s+['"]react/, reason: 'core 不得依赖 react' },
      { pattern: /from\s+['"]dexie/, reason: 'core 不得依赖 dexie' },
      { pattern: /from\s+['"]@\/infra/, reason: 'core 不得依赖 infra' },
      { pattern: /from\s+['"]@\/ui/, reason: 'core 不得依赖 ui' },
      { pattern: /\bwindow\.|\bdocument\.|chrome\.|browser\./, reason: 'core 不得访问浏览器 API' },
    ],
  },
  {
    dir: 'ui',
    forbidden: [{ pattern: /from\s+['"]@\/infra\/db/, reason: 'ui 不得直接访问数据库' }],
  },
];

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      files.push(...walk(full));
    } else if (/\.(ts|tsx)$/.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

const violations = [];

for (const rule of RULES) {
  const targetDir = join(root, rule.dir);
  let files;
  try {
    files = walk(targetDir);
  } catch {
    continue;
  }

  for (const file of files) {
    const content = readFileSync(file, 'utf8');
    const lines = content.split('\n');
    for (const forbidden of rule.forbidden) {
      lines.forEach((line, index) => {
        if (forbidden.pattern.test(line)) {
          violations.push(
            `${relative(process.cwd(), file)}:${index + 1}  ${forbidden.reason}  -> ${line.trim()}`,
          );
        }
      });
    }
  }
}

if (violations.length > 0) {
  console.error('分层依赖检查失败：');
  for (const violation of violations) {
    console.error(`  - ${violation}`);
  }
  process.exit(1);
}

console.log('分层依赖检查通过。');
