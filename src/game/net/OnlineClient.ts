import { CharacterId, InputSnapshot, StageId } from '../types';

export interface OnlinePlayerInfo {
  slot: 0 | 1;
  charId: CharacterId;
  ready: boolean;
}

export interface OnlineLobbyState {
  roomCode: string;
  stageId: StageId;
  localSlot: 0 | 1 | null;
  players: OnlinePlayerInfo[];
  connected: boolean;
  statusText: string;
}

export interface OnlineMatchStartPayload {
  seed: number;
  p1Char: CharacterId;
  p2Char: CharacterId;
  stageId: StageId;
  roundsToWin: 1 | 2 | 3;
}

export interface OnlineClientHandlers {
  onLobbyChange?: (state: OnlineLobbyState) => void;
  onMatchStart?: (payload: OnlineMatchStartPayload) => void;
  onRemoteInput?: (slot: 0 | 1, frame: number, snap: InputSnapshot) => void;
  onPeerLeft?: () => void;
  onError?: (reason: string) => void;
}

const WORKER_URL_STORAGE_KEY = 'jujutsu_pixel_cf_worker_url_v1';

export function getSavedWorkerUrl(): string {
  try {
    return localStorage.getItem(WORKER_URL_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setSavedWorkerUrl(url: string): void {
  try {
    const clean = url.trim().replace(/\/+$/, '');
    if (clean) localStorage.setItem(WORKER_URL_STORAGE_KEY, clean);
    else localStorage.removeItem(WORKER_URL_STORAGE_KEY);
  } catch {
    // ignore storage failures
  }
}

function resolveHttpBase(): string {
  const saved = getSavedWorkerUrl();
  if (saved) return saved;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'http://127.0.0.1:8787';
}

function resolveWsBase(): string {
  const httpBase = resolveHttpBase();
  return httpBase.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
}

export async function fetchOnlineStats(): Promise<{ online: number; inQueue: number } | null> {
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 2000);
    const resp = await fetch(`${resolveHttpBase()}/api/stats`, { signal: ctrl.signal });
    window.clearTimeout(timer);
    if (!resp.ok) return null;
    const ct = resp.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    const data = (await resp.json()) as { online?: number; inQueue?: number };
    if (typeof data.online !== 'number') return null;
    return { online: data.online, inQueue: data.inQueue ?? 0 };
  } catch {
    return null;
  }
}

export async function requestQuickMatch(): Promise<{ roomCode: string; slotHint: 0 | 1 } | null> {
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 3500);
    const resp = await fetch(`${resolveHttpBase()}/api/quickmatch`, {
      method: 'POST',
      signal: ctrl.signal,
    });
    window.clearTimeout(timer);
    if (!resp.ok) return null;
    const ct = resp.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    const data = (await resp.json()) as { roomCode?: string; slotHint?: 0 | 1 };
    if (!data.roomCode) return null;
    return { roomCode: data.roomCode, slotHint: data.slotHint ?? 0 };
  } catch {
    return null;
  }
}

/**
 * Browser WebSocket client connecting to the Cloudflare Durable Object MatchRoom.
 */
export class OnlineClient {
  private ws: WebSocket | null = null;
  private handlers: OnlineClientHandlers = {};
  private state: OnlineLobbyState = {
    roomCode: '',
    stageId: 'shrine',
    localSlot: null,
    players: [],
    connected: false,
    statusText: 'DISCONNECTED',
  };

  public setHandlers(handlers: OnlineClientHandlers): void {
    this.handlers = handlers;
  }

  public getState(): OnlineLobbyState {
    return { ...this.state, players: [...this.state.players] };
  }

  public connect(roomCode: string, initialChar: CharacterId): void {
    this.disconnect();
    const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'CURSE-77';
    this.state = {
      roomCode: cleanCode,
      stageId: 'shrine',
      localSlot: null,
      players: [],
      connected: false,
      statusText: `CONNECTING TO ${cleanCode}...`,
    };
    this.emitLobby();

    const url = `${resolveWsBase()}/ws/room/${encodeURIComponent(cleanCode)}?char=${encodeURIComponent(initialChar)}`;
    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      this.state.statusText = 'CLOUDFLARE WORKER URL UNREACHABLE';
      this.emitLobby();
      this.handlers.onError?.('WebSocket creation failed');
      return;
    }

    this.ws = socket;

    socket.addEventListener('open', () => {
      if (this.ws !== socket) return;
      this.state.connected = true;
      this.state.statusText = `CONNECTED — ROOM ${cleanCode}`;
      this.emitLobby();
    });

    socket.addEventListener('message', (ev) => {
      if (this.ws !== socket || typeof ev.data !== 'string') return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(ev.data) as Record<string, unknown>;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'welcome': {
          this.state.localSlot = (msg.slot as 0 | 1) ?? 0;
          if (typeof msg.stageId === 'string') this.state.stageId = msg.stageId as StageId;
          if (Array.isArray(msg.players)) this.state.players = msg.players as OnlinePlayerInfo[];
          this.state.statusText = `JOINED AS P${this.state.localSlot + 1} IN ${cleanCode}`;
          this.emitLobby();
          break;
        }
        case 'lobby_state': {
          if (typeof msg.stageId === 'string') this.state.stageId = msg.stageId as StageId;
          if (Array.isArray(msg.players)) this.state.players = msg.players as OnlinePlayerInfo[];
          const readyCount = this.state.players.filter((p) => p.ready).length;
          this.state.statusText =
            this.state.players.length < 2
              ? `WAITING FOR OPPONENT IN ${cleanCode}...`
              : `OPPONENT JOINED (${readyCount}/2 READY)`;
          this.emitLobby();
          break;
        }
        case 'match_start': {
          this.handlers.onMatchStart?.({
            seed: Number(msg.seed) || 1337,
            p1Char: (msg.p1Char as CharacterId) || 'yuji_itadori',
            p2Char: (msg.p2Char as CharacterId) || 'satoru_gojo',
            stageId: (msg.stageId as StageId) || 'shrine',
            roundsToWin: ((msg.roundsToWin as 1 | 2 | 3) || 2),
          });
          break;
        }
        case 'input': {
          const slot = msg.slot as 0 | 1;
          const frame = Number(msg.frame) || 0;
          const snap = msg.snap as InputSnapshot | undefined;
          if ((slot === 0 || slot === 1) && snap) {
            this.handlers.onRemoteInput?.(slot, frame, snap);
          }
          break;
        }
        case 'peer_left': {
          this.state.statusText = 'OPPONENT DISCONNECTED';
          this.emitLobby();
          this.handlers.onPeerLeft?.();
          break;
        }
      }
    });

    socket.addEventListener('error', () => {
      if (this.ws !== socket) return;
      this.state.connected = false;
      this.state.statusText = 'NO CLOUDFLARE WORKER DETECTED ON THIS HOST';
      this.emitLobby();
      this.handlers.onError?.('Worker WebSocket unreachable');
    });

    socket.addEventListener('close', () => {
      if (this.ws !== socket) return;
      this.state.connected = false;
      this.emitLobby();
    });
  }

  public selectCharacter(charId: CharacterId): void {
    this.send({ type: 'select_char', charId });
  }

  public selectStage(stageId: StageId): void {
    this.send({ type: 'select_stage', stageId });
  }

  public setReady(ready: boolean): void {
    this.send({ type: 'ready', ready });
  }

  public sendInput(frame: number, snap: InputSnapshot): void {
    this.send({ type: 'input', frame, snap });
  }

  public disconnect(): void {
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      try {
        old.close(1000, 'Client disconnected');
      } catch {
        // ignore
      }
    }
    this.state.connected = false;
    this.state.localSlot = null;
    this.state.players = [];
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private emitLobby(): void {
    this.handlers.onLobbyChange?.(this.getState());
  }
}
