import type { ExecutionContext, ScheduledController } from '@cloudflare/workers-types';
import { createApp, runScheduled, type Env } from './app';

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runScheduled(env));
  },
};
