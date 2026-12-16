import type { IncomingMessage, ServerResponse } from 'node:http';
import { fetchOverpassSpots, type OverpassSpotsRequest } from '../src/server/overpassSpots';

async function readJsonBody(req: IncomingMessage): Promise<OverpassSpotsRequest> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf-8');
  return raw
    ? (JSON.parse(raw) as OverpassSpotsRequest)
    : { lat: 35.4658, lng: 139.6223, selectedTags: ['walk_view'], radiusMeters: 2000 };
}

export default async function handler(
  req: IncomingMessage & { body?: OverpassSpotsRequest; method?: string },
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

  try {
    const body = req.body && typeof req.body === 'object' ? req.body : await readJsonBody(req);
    const result = await fetchOverpassSpots(body);
    res.statusCode = 200;
    res.end(JSON.stringify(result));
  } catch {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Invalid request payload' }));
  }
}
