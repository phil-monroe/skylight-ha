import { describe, it, expect, vi, beforeEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';

// Hoist mock before any imports that transitively depend on skylight.ts
vi.mock('../lib/skylight.js', () => ({
  getChores: vi.fn(),
  createChore: vi.fn(),
  updateChore: vi.fn(),
  deleteChore: vi.fn(),
  getFamilyMembers: vi.fn(),
}));

import * as skymock from '../lib/skylight.js';
import { choreRoutes } from '../routes/chores.js';
import { familyRoutes } from '../routes/family.js';
import { healthRoutes } from '../routes/health.js';
import { apiKeyMiddleware } from '../middleware/apiKey.js';
import { invalidateMemberCache } from '../lib/resolver.js';

const API_KEY = 'test-key';
process.env.BRIDGE_API_KEY = API_KEY;

// Realistic Skylight API response shape
const CHORES_RESPONSE = {
  data: [
    {
      id: '1',
      type: 'chores',
      attributes: {
        summary: 'Take out trash',
        status: 'pending',
        due_date: '2026-06-01',
        due_time: null,
        points: 5,
        recurring: false,
      },
      relationships: { category: { data: { id: 'cat-1', type: 'categories' } } },
    },
  ],
  included: [
    {
      id: 'cat-1',
      type: 'categories',
      attributes: { label: 'Phil', linked_to_profile: true, color: null },
    },
  ],
};

const FAMILY_MEMBERS = {
  data: [{ id: 'cat-1', type: 'profiles', attributes: { name: 'Phil' } }],
};

function buildApp(): FastifyInstance {
  const app = Fastify({ logger: false });
  app.addHook('onRequest', apiKeyMiddleware);
  app.register(healthRoutes);
  app.register(
    async (f) => {
      f.register(choreRoutes);
      f.register(familyRoutes);
    },
    { prefix: '/api/v1' },
  );
  return app;
}

let app: FastifyInstance;

beforeEach(async () => {
  vi.clearAllMocks();
  invalidateMemberCache();
  app = buildApp();
  await app.ready();
});

// ---------------------------------------------------------------------------
// GET /health
// ---------------------------------------------------------------------------

describe('GET /health', () => {
  it('returns 200 without an API key', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });
});

// ---------------------------------------------------------------------------
// API key enforcement
// ---------------------------------------------------------------------------

describe('API key middleware', () => {
  it('returns 401 with no key', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/chores' });
    expect(res.statusCode).toBe(401);
  });

  it('returns 401 with wrong key', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/chores',
      headers: { 'x-api-key': 'wrong-key' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('passes through with the correct key', async () => {
    vi.mocked(skymock.getChores).mockResolvedValue(CHORES_RESPONSE as never);
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/chores',
      headers: { 'x-api-key': API_KEY },
    });
    expect(res.statusCode).toBe(200);
  });
});

// ---------------------------------------------------------------------------
// GET /api/v1/chores
// ---------------------------------------------------------------------------

describe('GET /api/v1/chores', () => {
  it('returns normalized chores with assignee_name resolved from included', async () => {
    vi.mocked(skymock.getChores).mockResolvedValue(CHORES_RESPONSE as never);
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/chores',
      headers: { 'x-api-key': API_KEY },
    });
    expect(res.statusCode).toBe(200);
    const { data } = res.json();
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({
      id: '1',
      title: 'Take out trash',
      completed: false,
      assignee_id: 'cat-1',
      assignee_name: 'Phil',
    });
  });

  it('omits assignee_name for non-person categories', async () => {
    const withNonPerson = {
      ...CHORES_RESPONSE,
      included: [
        { id: 'cat-1', type: 'categories', attributes: { label: 'Chores', linked_to_profile: false, color: null } },
      ],
    };
    vi.mocked(skymock.getChores).mockResolvedValue(withNonPerson as never);
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/chores',
      headers: { 'x-api-key': API_KEY },
    });
    expect(res.json().data[0].assignee_name).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// POST /api/v1/chores
// ---------------------------------------------------------------------------

describe('POST /api/v1/chores', () => {
  it('returns 201 and calls createChore with the request body', async () => {
    vi.mocked(skymock.createChore).mockResolvedValue({ data: CHORES_RESPONSE.data[0] } as never);
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/chores',
      headers: { 'x-api-key': API_KEY, 'content-type': 'application/json' },
      payload: { title: 'Take out trash', assignee_id: 'cat-1', points: 5 },
    });
    expect(res.statusCode).toBe(201);
    expect(vi.mocked(skymock.createChore)).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Take out trash', assignee_id: 'cat-1' }),
    );
  });
});

// ---------------------------------------------------------------------------
// PATCH /api/v1/chores/by-name
// ---------------------------------------------------------------------------

describe('PATCH /api/v1/chores/by-name', () => {
  beforeEach(() => {
    vi.mocked(skymock.getFamilyMembers).mockResolvedValue(FAMILY_MEMBERS as never);
  });

  it('creates the chore (201) when not found', async () => {
    vi.mocked(skymock.getChores).mockResolvedValue({ data: [], included: [] } as never);
    vi.mocked(skymock.createChore).mockResolvedValue({ data: CHORES_RESPONSE.data[0] } as never);

    const res = await app.inject({
      method: 'PATCH',
      url: '/api/v1/chores/by-name',
      headers: { 'x-api-key': API_KEY, 'content-type': 'application/json' },
      payload: { title: 'Take out trash', assignee_name: 'Phil', completed: false, points: 5 },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().action).toBe('created');
    expect(vi.mocked(skymock.createChore)).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Take out trash', assignee_id: 'cat-1' }),
    );
  });

  it('updates the chore (200) when state differs', async () => {
    vi.mocked(skymock.getChores).mockResolvedValue(CHORES_RESPONSE as never);
    const updatedChore = {
      ...CHORES_RESPONSE.data[0],
      attributes: { ...CHORES_RESPONSE.data[0].attributes, status: 'completed' },
    };
    vi.mocked(skymock.updateChore).mockResolvedValue({ data: updatedChore } as never);

    const res = await app.inject({
      method: 'PATCH',
      url: '/api/v1/chores/by-name',
      headers: { 'x-api-key': API_KEY, 'content-type': 'application/json' },
      payload: { title: 'Take out trash', assignee_name: 'Phil', completed: true },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().action).toBe('updated');
    expect(vi.mocked(skymock.updateChore)).toHaveBeenCalledWith('1', { completed: true });
  });

  it('no-ops (200) when chore is already in the desired state', async () => {
    vi.mocked(skymock.getChores).mockResolvedValue(CHORES_RESPONSE as never);

    const res = await app.inject({
      method: 'PATCH',
      url: '/api/v1/chores/by-name',
      headers: { 'x-api-key': API_KEY, 'content-type': 'application/json' },
      payload: { title: 'Take out trash', assignee_name: 'Phil', completed: false },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().action).toBe('no-op');
    expect(vi.mocked(skymock.updateChore)).not.toHaveBeenCalled();
  });

  it('returns 404 when assignee_name does not match any family member', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/v1/chores/by-name',
      headers: { 'x-api-key': API_KEY, 'content-type': 'application/json' },
      payload: { title: 'Take out trash', assignee_name: 'Bob', completed: false },
    });
    expect(res.statusCode).toBe(404);
  });

  it('returns 409 with matched_ids when duplicate chores exist', async () => {
    const dupes = {
      data: [CHORES_RESPONSE.data[0], { ...CHORES_RESPONSE.data[0], id: '99' }],
      included: CHORES_RESPONSE.included,
    };
    vi.mocked(skymock.getChores).mockResolvedValue(dupes as never);

    const res = await app.inject({
      method: 'PATCH',
      url: '/api/v1/chores/by-name',
      headers: { 'x-api-key': API_KEY, 'content-type': 'application/json' },
      payload: { title: 'Take out trash', assignee_name: 'Phil', completed: false },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().matched_ids).toEqual(['1', '99']);
  });
});

// ---------------------------------------------------------------------------
// PATCH /api/v1/chores/:id
// ---------------------------------------------------------------------------

describe('PATCH /api/v1/chores/:id', () => {
  it('calls updateChore with the route id and body', async () => {
    vi.mocked(skymock.updateChore).mockResolvedValue({ data: CHORES_RESPONSE.data[0] } as never);
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/v1/chores/1',
      headers: { 'x-api-key': API_KEY, 'content-type': 'application/json' },
      payload: { completed: true },
    });
    expect(res.statusCode).toBe(200);
    expect(vi.mocked(skymock.updateChore)).toHaveBeenCalledWith('1', { completed: true });
  });

  it('accepts composite recurring IDs', async () => {
    vi.mocked(skymock.updateChore).mockResolvedValue({ data: CHORES_RESPONSE.data[0] } as never);
    const compositeId = '55780859-2026-06-06-0600';
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/chores/${compositeId}`,
      headers: { 'x-api-key': API_KEY, 'content-type': 'application/json' },
      payload: { completed: true },
    });
    expect(res.statusCode).toBe(200);
    expect(vi.mocked(skymock.updateChore)).toHaveBeenCalledWith(compositeId, expect.anything());
  });
});

// ---------------------------------------------------------------------------
// DELETE /api/v1/chores/:id
// ---------------------------------------------------------------------------

describe('DELETE /api/v1/chores/:id', () => {
  it('returns 204 and calls deleteChore', async () => {
    vi.mocked(skymock.deleteChore).mockResolvedValue(undefined as never);
    const res = await app.inject({
      method: 'DELETE',
      url: '/api/v1/chores/1',
      headers: { 'x-api-key': API_KEY },
    });
    expect(res.statusCode).toBe(204);
    expect(vi.mocked(skymock.deleteChore)).toHaveBeenCalledWith('1');
  });
});

// ---------------------------------------------------------------------------
// GET /api/v1/family-members
// ---------------------------------------------------------------------------

describe('GET /api/v1/family-members', () => {
  it('returns members with id and name', async () => {
    vi.mocked(skymock.getFamilyMembers).mockResolvedValue(FAMILY_MEMBERS as never);
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/family-members',
      headers: { 'x-api-key': API_KEY },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toEqual([{ id: 'cat-1', name: 'Phil' }]);
  });
});
