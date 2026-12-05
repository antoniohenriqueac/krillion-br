import type { D1Database } from '@cloudflare/workers-types';
import { RoomHost, type HostPlatform, type HostSocket } from '../src/live/host';
import type { RoomState } from '../src/live/engine';

/** WebSocket de mentira: guarda o que o servidor mandou. */
export class FakeSocket implements HostSocket {
  sent: any[] = [];
  open = true;
  lastPing: number;
  constructor(
    public seat: number,
    at: number,
  ) {
    this.lastPing = at;
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.open = false;
  }
  /** Último estado recebido. */
  get state() {
    return [...this.sent].reverse().find((m) => m.t === 'state');
  }
  last(t: string) {
    return [...this.sent].reverse().find((m) => m.t === t);
  }
}

/** Uma sala (RoomHost) com storage, alarme e sockets em memória — o que o Durable Object faz na Cloudflare. */
export class FakeRoom {
  stored: RoomState | undefined;
  alarmAt: number | null = null;
  sockets: FakeSocket[] = [];
  host: RoomHost;
  private platform: HostPlatform;
  constructor(
    db: D1Database | null,
    private clock: () => number,
  ) {
    const p: HostPlatform = {
      load: async () => (this.stored ? structuredClone(this.stored) : undefined),
      save: async (s) => {
        this.stored = structuredClone(s);
      },
      clear: async () => {
        this.stored = undefined;
        this.alarmAt = null;
      },
      setAlarm: async (at) => {
        this.alarmAt = at;
      },
      sockets: () => this.sockets.filter((s) => s.open).map((ws) => ({ ws, seat: ws.seat })),
      alive: (ws) => (ws as FakeSocket).open && this.clock() - (ws as FakeSocket).lastPing < 35_000,
      db,
      now: clock,
    };
    this.platform = p;
    this.host = new RoomHost(p);
  }

  /** Conecta como faria o Durable Object: confere o ingresso e aceita o socket. */
  async connect(ticket: string): Promise<FakeSocket | null> {
    const seat = await this.host.seatForTicket(ticket);
    if (seat === null) return null;
    const ws = new FakeSocket(seat, this.clock());
    this.sockets.push(ws);
    await this.host.connected(ws, seat);
    return ws;
  }

  async send(ws: FakeSocket, msg: unknown) {
    ws.lastPing = this.clock();
    await this.host.message(ws, ws.seat, JSON.stringify(msg));
  }

  async drop(ws: FakeSocket) {
    ws.open = false;
    await this.host.closed(ws, ws.seat);
  }

  /** Simula a hibernação: o objeto some da memória e volta só com o que está no storage. */
  hibernate() {
    this.host = new RoomHost(this.platform);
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
export function fakeRooms(db: D1Database | null, clock: () => number) {
  const rooms = new Map<string, FakeRoom>();
  const room = (code: string) => {
    if (!rooms.has(code)) rooms.set(code, new FakeRoom(db, clock));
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
