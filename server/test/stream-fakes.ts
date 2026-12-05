import type { D1Database } from '@cloudflare/workers-types';
import { StreamHost, type StreamAtt, type StreamPlatform } from '../src/stream/host';
import type { StreamRole, StreamState } from '../src/stream/engine';

/** WebSocket de mentira do modo streamer: guarda o que o servidor mandou e o attachment. */
export class StreamSocket {
  sent: any[] = [];
  raw: string[] = [];
  open = true;
  closeCode: number | null = null;
  constructor(public att: StreamAtt) {}
  send(data: string) {
    this.raw.push(data);
    this.sent.push(JSON.parse(data));
  }
  close(code?: number) {
    this.open = false;
    this.closeCode = code ?? 1000;
  }
  get state() {
    return this.last('state');
  }
  last(t: string) {
    return [...this.sent].reverse().find((m) => m.t === t);
  }
  all(t: string) {
    return this.sent.filter((m) => m.t === t);
  }
  clear() {
    this.sent = [];
    this.raw = [];
  }
}

/** Uma sala (StreamHost) com storage, alarme e sockets em memória — o que o StreamRoom faz na Cloudflare. */
export class FakeStream {
  stored: StreamState | undefined;
  alarmAt: number | null = null;
  sockets: StreamSocket[] = [];
  host: StreamHost;
  saves = 0;
  private platform: StreamPlatform;
  constructor(
    db: D1Database | null,
    private clock: () => number,
  ) {
    this.platform = {
      load: async () => (this.stored ? structuredClone(this.stored) : undefined),
      save: async (s) => {
        this.saves++;
        this.stored = structuredClone(s);
      },
      clear: async () => {
        this.stored = undefined;
        this.alarmAt = null;
      },
      setAlarm: async (at) => {
        this.alarmAt = at;
      },
      sockets: (role?: StreamRole) =>
        this.sockets.filter((s) => s.open && (!role || s.att.role === role)).map((ws) => ({ ws, att: structuredClone(ws.att) })),
      attach: (ws, att) => {
        (ws as StreamSocket).att = structuredClone(att);
      },
      db,
      now: clock,
    };
    this.host = new StreamHost(this.platform);
  }

  call(path: string, body?: unknown) {
    return this.host.handle(
      new Request(`https://live/${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
  }

  /** Conecta como faria o Durable Object: confere o ingresso e aceita o socket. */
  async connect(ticket: string): Promise<StreamSocket | null> {
    const att = await this.host.authorize(ticket);
    if (!att) return null;
    return this.connectAs(att);
  }

  /** Aceita um socket com o papel já decidido (para encher a sala sem emitir ingressos). */
  async connectAs(att: StreamAtt): Promise<StreamSocket> {
    const ws = new StreamSocket(structuredClone(att));
    this.sockets.push(ws);
    await this.host.connected(ws, structuredClone(att));
    return ws;
  }

  /**
   * Põe `n` sockets já aceitos na sala de uma vez (como os que o Durable Object devolve depois de hibernar),
   * sem passar por `connected` um a um — que no fake é O(N²) e deixa o teste lento.
   */
  fill(role: StreamRole, n: number, prefix = role): StreamSocket[] {
    const added = Array.from({ length: n }, (_, i) => new StreamSocket({ role, vid: `${prefix}${i}xyzw` }));
    this.sockets.push(...added);
    return added;
  }

  async send(ws: StreamSocket, msg: unknown) {
    await this.host.message(ws, structuredClone(ws.att), typeof msg === 'string' ? msg : JSON.stringify(msg));
  }

  async drop(ws: StreamSocket) {
    ws.open = false;
    await this.host.closed(ws, structuredClone(ws.att));
  }

  /** Hibernação: o objeto some da memória e volta só com o storage e os attachments. */
  hibernate() {
    this.host = new StreamHost(this.platform);
  }

  /** Dispara o alarme se já passou da hora. */
  async runAlarm() {
    if (this.alarmAt !== null && this.clock() >= this.alarmAt) {
      this.alarmAt = null;
      await this.host.alarm();
      return true;
    }
    return false;
  }
}

/** DurableObjectNamespace de mentira para as rotas do Worker. */
export function fakeStreams(db: D1Database | null, clock: () => number) {
  const rooms = new Map<string, FakeStream>();
  const room = (code: string) => {
    if (!rooms.has(code)) rooms.set(code, new FakeStream(db, clock));
    return rooms.get(code)!;
  };
  const ns = {
    idFromName: (name: string) => name,
    get: (id: string) => ({
      fetch: (url: string, init?: RequestInit) => room(id).host.handle(new Request(url, init)),
    }),
  };
  return { ns: ns as any, room, rooms };
}

/** D1 que registra todo SQL executado (para provar que o modo streamer não toca no ranking). */
export function recordingDb(db: D1Database) {
  const sql: string[] = [];
  const wrapped = {
    prepare(q: string) {
      sql.push(q);
      return db.prepare(q);
    },
    batch(stmts: unknown[]) {
      return (db as any).batch(stmts);
    },
  };
  return { db: wrapped as unknown as D1Database, sql };
}
