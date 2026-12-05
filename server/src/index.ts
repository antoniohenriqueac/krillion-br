import type { ExecutionContext, ScheduledController } from '@cloudflare/workers-types';
import { createApp, originAllowed, runScheduled, type Env } from './app';
import { isRoomCode } from './live/host';

export { LiveRoom } from './live/room';
export { StreamRoom } from './stream/room';

const app = createApp();
const WS_ROUTE = /^\/api\/(live|stream)\/rooms\/([A-Za-z0-9]{6})\/ws$/;

/**
 * WebSocket das salas (1x1 em /api/live, modo streamer em /api/stream): vai direto para o Durable Object (fora do Hono, cujo
 * middleware de CORS mexeria nos cabeçalhos da resposta 101). Navegador não manda
 * Authorization em WebSocket: a autenticação é o ingresso da sala (?ticket=),
 * emitido pelo POST /api/live/rooms[/:code/join] — que exige o token da conta — ou,
 * no modo streamer, pelo POST /api/stream/rooms[/:code/host] (host, com conta) e
 * /api/stream/rooms/:code/viewer (viewer/overlay anônimos, assinados pela sala).
 */
export async function routeWebSocket(request: Request, env: Env): Promise<Response | null> {
  const m = WS_ROUTE.exec(new URL(request.url).pathname);
  if (!m) return null;
  const ns = m[1] === 'stream' ? env.STREAMS : env.ROOMS;
  if (!ns) return new Response(m[1] === 'stream' ? 'modo streamer indisponível' : '1x1 ao vivo indisponível', { status: 503 });
  const origin = request.headers.get('Origin');
  if (origin && !originAllowed(origin, env.EXTRA_ORIGINS)) return new Response('origem não permitida', { status: 403 });
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('esperado WebSocket', { status: 426 });
  const code = m[2].toUpperCase();
  if (!isRoomCode(code)) return new Response('sala não encontrada', { status: 404 });
  const stub = ns.get(ns.idFromName(code));
  return stub.fetch(request as never) as unknown as Response;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    return (await routeWebSocket(request, env)) ?? app.fetch(request, env, ctx);
  },
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runScheduled(env));
  },
};
