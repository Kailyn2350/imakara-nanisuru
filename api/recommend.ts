import type { IncomingMessage, ServerResponse } from 'node:http';
import { isValidRecommendRequest, recommendPlaces } from '../src/server/hotpepper';

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf-8') || 'null');
}

// Vercel Serverless Function / Vite 개발 서버 공용 핸들러
export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }

  const body = req.body ?? (await readJsonBody(req).catch(() => null));
  if (!isValidRecommendRequest(body)) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Invalid request payload' }));
    return;
  }
  const result = await recommendPlaces(body, {
    HOTPEPPER_API_KEY: process.env.HOTPEPPER_API_KEY,
    AFFILIATE_BASE_URL: process.env.AFFILIATE_BASE_URL,
  });
  res.statusCode = 200;
  res.end(JSON.stringify(result));
}
