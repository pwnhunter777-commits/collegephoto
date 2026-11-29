import type {IncomingMessage, ServerResponse} from 'node:http';
import {getApiApp} from '../server-app';

export const config = {
  maxDuration: 30,
};

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const rewrittenPath = parsedUrl.searchParams.get('__path');
    if (rewrittenPath !== null) {
      parsedUrl.searchParams.delete('__path');
      if (parsedUrl.pathname === '/api' || parsedUrl.pathname === '/api/index') {
        const cleanSubpath = rewrittenPath.replace(/^\/+/, '');
        const qs = parsedUrl.searchParams.toString();
        req.url = `/api/${cleanSubpath}${qs ? `?${qs}` : ''}`;
      } else {
        const qs = parsedUrl.searchParams.toString();
        req.url = `${parsedUrl.pathname}${qs ? `?${qs}` : ''}`;
      }
    }

    const app = await getApiApp();
    app(req, res);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Server initialization error.',
      }),
    );
  }
}
