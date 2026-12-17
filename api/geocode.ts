import type { IncomingMessage, ServerResponse } from 'node:http';
import { searchJapanLocations } from '../src/server/geocode';

export default async function handler(
  req: IncomingMessage & { method?: string; url?: string },
  res: ServerResponse
): Promise<void> {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url || '/', 'http://localhost');
  const q = parsedUrl.searchParams.get('q') || '';
  const langParam = parsedUrl.searchParams.get('lang');
  const lang = langParam === 'ko' || langParam === 'en' ? langParam : 'ja';
  const data = await searchJapanLocations(q, lang);
  res.statusCode = 200;
  res.end(JSON.stringify(data));
}
