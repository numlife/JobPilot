/** 同一版本的三浏览器产物合成一个可解压使用的总包。 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

const release = resolve('release');
const output = resolve('apps/extension/.output');
const targets = [
  { name: 'chrome', directory: 'Chrome' },
  { name: 'edge', directory: 'Edge' },
  { name: 'firefox', directory: 'Firefox' },
];
const versions = targets.map(
  ({ name }) =>
    JSON.parse(readFileSync(join(output, `${name}-mv3`, 'manifest.json'), 'utf8')).version,
);
const version = versions[0];
if (
  typeof version !== 'string' ||
  !/^\d+\.\d+\.\d+$/.test(version) ||
  versions.some((item) => item !== version)
) {
  throw new Error('三浏览器版本不一致，请先运行 pnpm build:all');
}
mkdirSync(release, { recursive: true });
const staging = mkdtempSync(join(release, '.jobpilot-stage-'));
const root = join(staging, `JobPilot-v${version}`);
const zip = join(release, `jobpilot-v${version}-all-browsers.zip`);
const quote = (value) => `'${value.replaceAll("'", "''")}'`;
try {
  mkdirSync(root);
  for (const { name, directory } of targets) {
    cpSync(join(output, `${name}-mv3`), join(root, directory), {
      recursive: true,
      filter: (path) => !path.endsWith('.map'),
    });
  }
  cpSync(resolve('docs/INSTALL.md'), join(root, '安装与使用说明.md'));
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Compress-Archive -LiteralPath ${quote(root)} -DestinationPath ${quote(zip)} -Force`,
    ],
    { stdio: 'inherit' },
  );
  const archives = [
    zip,
    ...targets.map(({ name }) => join(release, `jobpilot-${name}-v${version}.zip`)),
  ];
  const hashes = archives.map(
    (path) =>
      `${createHash('sha256').update(readFileSync(path)).digest('hex')}  ${path.split(sep).at(-1)}`,
  );
  writeFileSync(join(release, `jobpilot-v${version}-SHA256SUMS.txt`), hashes.join('\n') + '\n');
  console.log(`OK 三浏览器总包：${zip}`);
} finally {
  // 只清理本脚本在 release 中新建的临时目录，先检查绝对路径边界。
  const verified = resolve(staging);
  if (
    !verified.startsWith(release + sep) ||
    !verified.split(sep).at(-1)?.startsWith('.jobpilot-stage-')
  ) {
    console.error('临时目录超出打包目录，已保留目录并跳过清理');
  } else {
    rmSync(verified, { recursive: true, force: true });
  }
}
