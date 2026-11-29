import type {IncomingMessage, ServerResponse} from 'node:http';
import {getApiApp} from '../server-app.ts';

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const app = await getApiApp();
  app(req, res);
}
