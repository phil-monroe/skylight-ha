import type { FastifyInstance } from 'fastify';
import {
  getChores,
  createChore,
  updateChore,
  deleteChore,
  type SkylightChore,
  type SkylightCategory,
} from '../lib/skylight.js';
import {
  resolveMemberName,
  resolveChoreByName,
  NotFound,
  AmbiguousMatch,
  type FlatChore,
} from '../lib/resolver.js';

export async function choreRoutes(app: FastifyInstance): Promise<void> {
  // GET /chores
  app.get('/chores', async (_req, reply) => {
    const data = await getChores();
    const catMap = buildCategoryMap(data.included ?? []);
    reply.send({ data: data.data.map(c => normalizeChore(c, catMap)) });
  });

  // POST /chores
  app.post('/chores', async (req, reply) => {
    const body = req.body as {
      title: string;
      due_date?: string;
      assignee_id?: string;
      points?: number;
      recurring?: boolean;
      [key: string]: unknown;
    };
    const result = await createChore(body);
    reply.status(201).send({ data: normalizeChore(result.data, new Map()) });
  });

  // PATCH /chores/by-name  — static route must be registered before /:id
  app.patch('/chores/by-name', async (req, reply) => {
    const body = req.body as {
      title: string;
      assignee_name?: string;
      completed?: boolean;
      points?: number;
      [key: string]: unknown;
    };

    // Resolve optional assignee name → ID
    let assigneeId: string | null = null;
    if (body.assignee_name) {
      try {
        assigneeId = await resolveMemberName(body.assignee_name);
      } catch (err) {
        if (err instanceof NotFound) return reply.status(404).send({ error: err.message });
        throw err;
      }
    }

    // Fetch current chores
    const choreData = await getChores();
    const catMap = buildCategoryMap(choreData.included ?? []);
    const flat: FlatChore[] = choreData.data.map(c => ({
      id: c.id,
      title: c.attributes.summary,
      assigneeId: c.relationships?.category?.data?.id ?? null,
      completed: c.attributes.status === 'completed',
    }));

    let choreId: string | null;
    try {
      choreId = resolveChoreByName(flat, body.title, assigneeId);
    } catch (err) {
      if (err instanceof NotFound) {
        choreId = null;
      } else if (err instanceof AmbiguousMatch) {
        return reply.status(409).send({ error: err.message, matched_ids: err.ids });
      } else {
        throw err;
      }
    }

    if (choreId === null) {
      // Create
      const { title, assignee_name: _name, ...rest } = body;
      const result = await createChore({ title, assignee_id: assigneeId ?? undefined, ...rest });
      return reply.status(201).send({ data: normalizeChore(result.data, catMap), action: 'created' });
    }

    // Check if already in desired state
    const existing = flat.find(c => c.id === choreId)!;
    const desiredCompleted = body.completed ?? false;
    if (existing.completed === desiredCompleted) {
      return reply.send({ data: { id: choreId }, action: 'no-op' });
    }

    // Update
    const result = await updateChore(choreId, { completed: desiredCompleted });
    return reply.send({ data: normalizeChore(result.data, catMap), action: 'updated' });
  });

  // PATCH /chores/:id
  app.patch<{ Params: { id: string } }>('/chores/:id', async (req, reply) => {
    const result = await updateChore(req.params.id, req.body as Record<string, unknown>);
    reply.send({ data: normalizeChore(result.data, new Map()) });
  });

  // DELETE /chores/:id
  app.delete<{ Params: { id: string } }>('/chores/:id', async (req, reply) => {
    await deleteChore(req.params.id);
    reply.status(204).send();
  });
}

function buildCategoryMap(
  included: SkylightCategory[],
): Map<string, { label: string; linkedToProfile: boolean }> {
  const map = new Map<string, { label: string; linkedToProfile: boolean }>();
  for (const item of included) {
    if (item.type === 'categories') {
      map.set(item.id, {
        label: item.attributes.label,
        linkedToProfile: item.attributes.linked_to_profile,
      });
    }
  }
  return map;
}

function normalizeChore(
  chore: SkylightChore,
  catMap: Map<string, { label: string; linkedToProfile: boolean }>,
): object {
  const categoryId = chore.relationships?.category?.data?.id ?? null;
  const category = categoryId ? catMap.get(categoryId) : null;
  return {
    id: chore.id,
    title: chore.attributes.summary,
    status: chore.attributes.status,
    completed: chore.attributes.status === 'completed',
    due_date: chore.attributes.due_date,
    due_time: chore.attributes.due_time,
    points: chore.attributes.points,
    recurring: chore.attributes.recurring,
    assignee_id: categoryId,
    assignee_name: category?.linkedToProfile ? category.label : null,
  };
}
