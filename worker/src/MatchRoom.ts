import { DurableObject } from 'cloudflare:workers';

export interface PlayerAttachment {
  slot: 0 | 1;
  charId: string;
  ready: boolean;
}

export interface RoomEnv {
  MATCH_ROOM: DurableObjectNamespace<MatchRoom>;
  MATCHMAKER: DurableObjectNamespace;
}

/**
 * Stateful 1v1 match room using Cloudflare Durable Objects WebSocket Hibernation API.
 * Coordinates character/stage selection, deterministic seed broadcast, and frame inputs.
 */
export class MatchRoom extends DurableObject<RoomEnv> {
  private stageId = 'shrine';

  constructor(ctx: DurableObjectState, env: RoomEnv) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => {
      const savedStage = await this.ctx.storage.get<string>('stageId');
      if (savedStage) this.stageId = savedStage;
    });
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket Upgrade', { status: 426 });
    }

    const active = this.ctx.getWebSockets();
    const usedSlots = new Set<number>();
    for (const ws of active) {
      const att = ws.deserializeAttachment() as PlayerAttachment | null;
      if (att) usedSlots.add(att.slot);
    }

    const freeSlot: 0 | 1 | null = !usedSlots.has(0) ? 0 : !usedSlots.has(1) ? 1 : null;
    if (freeSlot === null) {
      return new Response('Room is full', { status: 409 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const url = new URL(request.url);
    const charId = url.searchParams.get('char') || (freeSlot === 0 ? 'yuji_itadori' : 'satoru_gojo');
    const attachment: PlayerAttachment = {
      slot: freeSlot,
      charId,
      ready: false,
    };

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(attachment);

    server.send(
      JSON.stringify({
        type: 'welcome',
        slot: freeSlot,
        stageId: this.stageId,
        players: this.collectPlayers(),
      })
    );

    this.broadcastLobbyState();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') return;
    const att = ws.deserializeAttachment() as PlayerAttachment | null;
    if (!att) return;

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(message) as Record<string, unknown>;
    } catch {
      return;
    }

    switch (msg.type) {
      case 'select_char': {
        if (typeof msg.charId === 'string') {
          att.charId = msg.charId;
          ws.serializeAttachment(att);
          this.broadcastLobbyState();
        }
        break;
      }
      case 'select_stage': {
        if (att.slot === 0 && typeof msg.stageId === 'string') {
          this.stageId = msg.stageId;
          await this.ctx.storage.put('stageId', this.stageId);
          this.broadcastLobbyState();
        }
        break;
      }
      case 'ready': {
        att.ready = Boolean(msg.ready);
        ws.serializeAttachment(att);
        this.broadcastLobbyState();
        this.maybeStartMatch();
        break;
      }
      case 'input': {
        this.broadcastExcept(ws, {
          type: 'input',
          slot: att.slot,
          frame: msg.frame,
          snap: msg.snap,
        });
        break;
      }
      case 'ping': {
        ws.send(JSON.stringify({ type: 'pong', t: msg.t }));
        break;
      }
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const att = ws.deserializeAttachment() as PlayerAttachment | null;
    try {
      ws.close(1000, 'Closed');
    } catch {
      // already closed
    }
    this.broadcastExcept(ws, { type: 'peer_left', slot: att?.slot ?? null });
    this.broadcastLobbyState();
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  private collectPlayers(): PlayerAttachment[] {
    const out: PlayerAttachment[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as PlayerAttachment | null;
      if (att) out.push(att);
    }
    return out.sort((a, b) => a.slot - b.slot);
  }

  private maybeStartMatch(): void {
    const players = this.collectPlayers();
    const p1 = players.find((p) => p.slot === 0);
    const p2 = players.find((p) => p.slot === 1);
    if (!p1 || !p2 || !p1.ready || !p2.ready) return;

    const seed = Math.floor(Math.random() * 0x7fffffff) || 1337;
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as PlayerAttachment | null;
      if (att) {
        att.ready = false;
        ws.serializeAttachment(att);
      }
    }

    this.broadcastAll({
      type: 'match_start',
      seed,
      p1Char: p1.charId,
      p2Char: p2.charId,
      stageId: this.stageId,
      roundsToWin: 2,
    });
  }

  private broadcastAll(payload: unknown): void {
    const raw = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(raw);
      } catch {
        // ignore broken socket
      }
    }
  }

  private broadcastExcept(sender: WebSocket, payload: unknown): void {
    const raw = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === sender) continue;
      try {
        ws.send(raw);
      } catch {
        // ignore broken socket
      }
    }
  }

  private broadcastLobbyState(): void {
    this.broadcastAll({
      type: 'lobby_state',
      stageId: this.stageId,
      players: this.collectPlayers(),
    });
  }
}
