import type { FastifyRequest, FastifyReply, HookHandlerDoneFunction } from 'fastify';

export function apiKeyMiddleware(
  req: FastifyRequest,
  reply: FastifyReply,
  done: HookHandlerDoneFunction,
): void {
  const path = req.url.split('?')[0];
  if (path === '/health') return done();

  const key = req.headers['x-api-key'];
  if (!key || key !== process.env.BRIDGE_API_KEY) {
    reply.status(401).send({ error: 'Unauthorized' });
    return;
  }
  done();
}
