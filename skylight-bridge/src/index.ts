import Fastify from 'fastify';
import { healthRoutes } from './routes/health.js';
import { choreRoutes } from './routes/chores.js';
import { familyRoutes } from './routes/family.js';
import { apiKeyMiddleware } from './middleware/apiKey.js';

const PORT = parseInt(process.env.PORT ?? '3742', 10);
const LOG_LEVEL = process.env.LOG_LEVEL ?? 'info';

const REQUIRED_VARS = ['SKYLIGHT_EMAIL', 'SKYLIGHT_PASSWORD', 'SKYLIGHT_FRAME_ID', 'BRIDGE_API_KEY'];
for (const key of REQUIRED_VARS) {
  if (!process.env[key]) {
    console.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

const app = Fastify({ logger: { level: LOG_LEVEL } });

app.addHook('onRequest', apiKeyMiddleware);

app.setErrorHandler((error, _req, reply) => {
  app.log.error(error);
  const status = 'statusCode' in error && typeof error.statusCode === 'number' ? error.statusCode : 500;
  reply.status(status).send({ error: error.message });
});

await app.register(healthRoutes);
await app.register(
  async fastify => {
    await fastify.register(choreRoutes);
    await fastify.register(familyRoutes);
  },
  { prefix: '/api/v1' },
);

try {
  await app.listen({ port: PORT, host: '0.0.0.0' });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
