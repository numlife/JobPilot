import { execSync } from 'node:child_process';

const TARGETS = ['chrome', 'edge', 'firefox'];

for (const browser of TARGETS) {
  console.log(`\n=== building ${browser} ===`);
  execSync(`pnpm --filter @jobpilot/extension exec wxt build -b ${browser}`, {
    stdio: 'inherit',
  });
}

console.log('\nAll browser builds finished.');
