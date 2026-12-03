import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';

const FIXTURE_ROOT = resolve('e2e/fixtures');

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

export interface FixtureServer {
  url: string;
  close: () => Promise<void>;
}

export async function startFixtureServer(): Promise<FixtureServer> {
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
    const relative = pathname === '/' ? 'native-form.html' : decodeURIComponent(pathname.slice(1));
    const filePath = normalize(join(FIXTURE_ROOT, relative));

    if (!filePath.startsWith(FIXTURE_ROOT + sep)) {
      response.statusCode = 403;
      response.end('forbidden');
      return;
    }

    try {
      const content = await readFile(filePath);
      response.setHeader('Content-Type', CONTENT_TYPES[extname(filePath)] ?? 'text/plain');
      response.end(content);
    } catch {
      response.statusCode = 404;
      response.end('not found');
    }
  });

  await new Promise<void>((resolveListen) => {
    server.listen(0, '127.0.0.1', () => resolveListen());
  });

  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('无法获取 fixture server 端口');
  }

  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolveClose) => {
        server.close(() => resolveClose());
      }),
  };
}
