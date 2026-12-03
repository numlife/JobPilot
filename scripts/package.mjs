/**
 * 将三浏览器构建产物打包为可分发的 zip。
 * 用法：pnpm package:all（先 pnpm build:all）
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const OUTPUT = resolve('apps/extension/.output');
const RELEASE = resolve('release');

const TARGETS = [
  { name: 'chrome', dir: 'chrome-mv3', file: 'jobpilot-chrome-v' },
  { name: 'edge', dir: 'edge-mv3', file: 'jobpilot-edge-v' },
  { name: 'firefox', dir: 'firefox-mv3', file: 'jobpilot-firefox-v' },
];

mkdirSync(RELEASE, { recursive: true });

for (const target of TARGETS) {
  const source = resolve(OUTPUT, target.dir);
  if (!existsSync(source)) {
    console.error(`缺少产物 ${source}，请先运行 pnpm build:all`);
    process.exit(1);
  }
  const manifest = JSON.parse(readFileSync(resolve(source, 'manifest.json'), 'utf8'));
  const version = manifest.version;
  const zip = resolve(RELEASE, `${target.file}${version}.zip`);

  // Compress-Archive 保留目录结构，解压后即为扩展根目录（含 manifest.json）。
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${source}\\*' -DestinationPath '${zip}' -Force`,
    ],
    { stdio: 'inherit' },
  );

  const sizeKb = (statSync(zip).size / 1024).toFixed(1);
  console.log(
    `OK ${target.name} v${version} -> release/${target.file}${version}.zip (${sizeKb} KB)`,
  );
}

console.log('\n安装方式：解压 zip → 浏览器扩展页 → 开发者模式 → 加载已解压的扩展程序。');
console.log(
  'Firefox：about:debugging#/runtime/this-firefox → 临时载入附加组件 → 选择解压目录中的 manifest.json。',
);
