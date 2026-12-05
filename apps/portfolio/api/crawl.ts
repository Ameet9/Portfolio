// Vercel function: runs Crawl Finder online.
// POST /api/crawl streams one crawl as NDJSON; GET /api/crawl returns limits.
// The logic (validation, SSRF guard, rate limits, streaming) lives with the
// project in projects/crawl-finder/server/src/online.ts; this file only wires it up.
import { handleOnlineRequest, loadOnlineSettings } from '../../../projects/crawl-finder/server/src/online.js';

const settings = loadOnlineSettings();

export function GET(request: Request): Promise<Response> {
  return handleOnlineRequest(request, settings);
}

export function POST(request: Request): Promise<Response> {
  return handleOnlineRequest(request, settings);
}

export function OPTIONS(request: Request): Promise<Response> {
  return handleOnlineRequest(request, settings);
}
