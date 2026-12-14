import { MatchRoom } from './MatchRoom';
import { Matchmaker } from './Matchmaker';

export { MatchRoom, Matchmaker };

export interface Env {
  ASSETS: Fetcher;
  MATCH_ROOM: DurableObjectNamespace<MatchRoom>;
  MATCHMAKER: DurableObjectNamespace<Matchmaker>;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // WebSocket room endpoint: /ws/room/CURSE-77
    if (url.pathname.startsWith('/ws/room/')) {
      const rawCode = url.pathname.slice('/ws/room/'.length).trim().toUpperCase();
      const roomCode = rawCode.replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
      if (!roomCode) {
        return new Response('Invalid room code', { status: 400 });
      }
      const id = env.MATCH_ROOM.idFromName(roomCode);
      const stub = env.MATCH_ROOM.get(id);
      return stub.fetch(request);
    }

    // Matchmaking & stats endpoints
    if (url.pathname === '/api/quickmatch' || url.pathname === '/api/stats') {
      const id = env.MATCHMAKER.idFromName('global');
      const stub = env.MATCHMAKER.get(id);
      const resp = await stub.fetch(request);
      const headers = new Headers(resp.headers);
      for (const [k, v] of Object.entries(CORS_HEADERS)) {
        headers.set(k, v);
      }
      return new Response(resp.body, { status: resp.status, headers });
    }

    // Serve static Vite game assets from ./dist
    return env.ASSETS.fetch(request);
  },
};
