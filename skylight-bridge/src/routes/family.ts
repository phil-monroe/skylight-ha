import type { FastifyInstance } from 'fastify';
import { getFamilyMembers } from '../lib/skylight.js';

export async function familyRoutes(app: FastifyInstance): Promise<void> {
  app.get('/family-members', async (_req, reply) => {
    const response = await getFamilyMembers();
    const members = response.data.map(p => ({
      id: p.id,
      name: p.attributes.name,
    }));
    reply.send({ data: members });
  });
}
