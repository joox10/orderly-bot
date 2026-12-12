import { serve } from '../../dashboard/worker.mjs';

export const onRequest = (ctx) => serve({ request: ctx.request, env: ctx.env, waitUntil: (p) => ctx.waitUntil(p) });
