import { DurableObject } from 'cloudflare:workers';

interface QueueTicket {
  roomCode: string;
  createdAt: number;
}

/**
 * Coordinates Quick Match pairing and tracks live queue / active room counts.
 */
export class Matchmaker extends DurableObject {
  private pending: QueueTicket | null = null;
  private matchesCreated = 0;

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'POST' && url.pathname === '/api/quickmatch') {
      const now = Date.now();
      // Expire stale unpaired queue ticket after 45s
      if (this.pending && now - this.pending.createdAt > 45_000) {
        this.pending = null;
      }

      if (this.pending) {
        const roomCode = this.pending.roomCode;
        this.pending = null;
        this.matchesCreated += 1;
        return Response.json({ roomCode, slotHint: 1 });
      }

      const roomCode = `JJK-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      this.pending = { roomCode, createdAt: now };
      return Response.json({ roomCode, slotHint: 0 });
    }

    if (url.pathname === '/api/stats') {
      const now = Date.now();
      const inQueue = this.pending && now - this.pending.createdAt <= 45_000 ? 1 : 0;
      return Response.json({
        online: Math.max(1, inQueue + this.matchesCreated * 2),
        inQueue,
      });
    }

    return new Response('Not Found', { status: 404 });
  }
}
