#!/usr/bin/env node
/**
 * AI 服务启动/测试包装器。
 * 优先使用 apps/ai-service/.venv 中的解释器，避免污染全局 Python。
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const serviceDir = resolve('apps/ai-service');
const candidates = [
  join(serviceDir, '.venv', 'Scripts', 'python.exe'),
  join(serviceDir, '.venv', 'bin', 'python'),
];
const python = candidates.find((path) => existsSync(path)) ?? 'python';

const command = process.argv[2] ?? 'dev';
const args =
  command === 'test'
    ? ['-m', 'pytest']
    : ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8765', '--reload'];

const child = spawn(python, args, { cwd: serviceDir, stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 0));
