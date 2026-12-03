import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const TARGETS = [
  {
    name: 'chrome',
    dir: 'apps/extension/.output/chrome-mv3',
    optionalKey: 'optional_host_permissions',
  },
  {
    name: 'edge',
    dir: 'apps/extension/.output/edge-mv3',
    optionalKey: 'optional_host_permissions',
  },
  {
    name: 'firefox',
    dir: 'apps/extension/.output/firefox-mv3',
    optionalKey: 'optional_permissions',
  },
];

const EXPECTED_PERMISSIONS = ['activeTab', 'scripting', 'storage'];
const EXPECTED_HOSTS = ['http://127.0.0.1/*', 'http://localhost/*'];
const EXPECTED_OPTIONAL = ['http://*/*', 'https://*/*'];
const FORBIDDEN_PERMISSIONS = ['<all_urls>', 'tabs', 'cookies', 'webRequest', 'history', 'proxy'];

function sorted(value) {
  return [...(value ?? [])].sort();
}

function sameSet(actual, expected) {
  return JSON.stringify(sorted(actual)) === JSON.stringify(sorted(expected));
}

let failures = 0;
let checked = 0;

for (const target of TARGETS) {
  const manifestPath = resolve(target.dir, 'manifest.json');
  if (!existsSync(manifestPath)) {
    console.log(`SKIP  ${target.name.padEnd(8)} ${manifestPath} 不存在（尚未构建）`);
    continue;
  }

  checked += 1;
  const raw = readFileSync(manifestPath, 'utf8');
  const manifest = JSON.parse(raw);
  const problems = [];

  if (!sameSet(manifest.permissions, EXPECTED_PERMISSIONS)) {
    problems.push(`permissions 不符: ${JSON.stringify(manifest.permissions)}`);
  }

  if (!sameSet(manifest.host_permissions, EXPECTED_HOSTS)) {
    problems.push(`host_permissions 不符: ${JSON.stringify(manifest.host_permissions)}`);
  }

  if (!sameSet(manifest[target.optionalKey], EXPECTED_OPTIONAL)) {
    problems.push(`${target.optionalKey} 不符: ${JSON.stringify(manifest[target.optionalKey])}`);
  }

  if (manifest.content_scripts !== undefined) {
    problems.push('不应声明 content_scripts（必须按需注入）');
  }

  if (raw.includes('<all_urls>')) {
    problems.push('出现 <all_urls>');
  }

  for (const forbidden of FORBIDDEN_PERMISSIONS) {
    if ((manifest.permissions ?? []).includes(forbidden)) {
      problems.push(`出现禁止权限 ${forbidden}`);
    }
  }

  const csp = JSON.stringify(manifest.content_security_policy ?? {});
  if (csp.includes('unsafe-eval') || csp.includes('unsafe-inline')) {
    problems.push('CSP 包含 unsafe-eval/unsafe-inline');
  }

  if (target.name === 'firefox') {
    const gecko = manifest.browser_specific_settings?.gecko;
    if (gecko?.id === undefined) {
      problems.push('缺少 browser_specific_settings.gecko.id');
    }
    if (gecko?.strict_min_version === undefined) {
      problems.push('缺少 gecko.strict_min_version');
    }
  }

  if (problems.length === 0) {
    console.log(`OK    ${target.name.padEnd(8)} 权限基线符合预期`);
  } else {
    failures += 1;
    console.log(`FAIL  ${target.name.padEnd(8)}`);
    for (const problem of problems) {
      console.log(`      - ${problem}`);
    }
  }
}

if (checked === 0) {
  console.error('权限审计失败：未找到任何构建产物，请先运行 pnpm build:all。');
  process.exit(1);
}

if (failures > 0) {
  console.error(`\n权限审计失败：${failures} 个目标不符合基线。`);
  process.exit(1);
}

console.log('\n权限审计通过。');
