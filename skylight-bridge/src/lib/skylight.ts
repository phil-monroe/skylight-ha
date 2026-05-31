/**
 * All direct HTTP calls to app.ourskylight.com live here.
 * When the Skylight API changes, this is the only file that needs updating.
 *
 * Endpoints discovered via HAR capture against the Skylight web app.
 * PATCH /chores/:id accepts a partial JSON:API document (status field only
 * is confirmed safe; full-document merge is not required).
 * Composite IDs for recurring chores (e.g. "55780859-2025-12-29-0600") are
 * accepted verbatim by PATCH and DELETE.
 */

import { request } from 'undici';
import { getToken, authenticate, invalidateToken } from './auth.js';

const SKYLIGHT_BASE = 'https://app.ourskylight.com';
const frameId = () => process.env.SKYLIGHT_FRAME_ID!;

type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

async function skyfetch(method: HttpMethod, path: string, body?: unknown): Promise<unknown> {
  const doRequest = async (token: string) =>
    request(`${SKYLIGHT_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: body != null ? JSON.stringify(body) : undefined,
    });

  let token = await getToken();
  let res = await doRequest(token);

  if (res.statusCode === 401) {
    invalidateToken();
    token = await authenticate();
    res = await doRequest(token);
  }

  if (res.statusCode >= 400) {
    const text = await res.body.text();
    throw new Error(`Skylight API ${res.statusCode}: ${text}`);
  }

  if (res.statusCode === 204 || method === 'DELETE') {
    await res.body.dump();
    return null;
  }

  return res.body.json();
}

// ---- Types ----------------------------------------------------------------

export interface SkylightChore {
  id: string;
  type: 'chores';
  attributes: {
    summary: string;
    status: 'pending' | 'completed';
    due_date: string | null;
    due_time: string | null;
    points: number | null;
    recurring: boolean;
  };
  relationships?: {
    category?: {
      data: { id: string; type: string } | null;
    };
  };
}

export interface SkylightCategory {
  id: string;
  type: 'categories';
  attributes: {
    label: string;
    linked_to_profile: boolean;
    color: string | null;
  };
}

export interface ChoresResponse {
  data: SkylightChore[];
  included?: SkylightCategory[];
}

export interface SkylightProfile {
  id: string;
  type: string;
  attributes: {
    name: string;
    avatar_url?: string | null;
  };
}

export interface ProfilesResponse {
  data: SkylightProfile[];
}

// ---- API calls ------------------------------------------------------------

export async function getChores(): Promise<ChoresResponse> {
  return skyfetch('GET', `/api/v3/frames/${frameId()}/chores`) as Promise<ChoresResponse>;
}

export interface CreateChoreInput {
  title: string;
  due_date?: string | null;
  assignee_id?: string | null;
  points?: number | null;
  recurring?: boolean;
  [key: string]: unknown;
}

export async function createChore(input: CreateChoreInput): Promise<{ data: SkylightChore }> {
  const { title, due_date, assignee_id, points, recurring, ...passthrough } = input;
  const body = {
    data: {
      type: 'chores',
      attributes: {
        summary: title,
        due_date: due_date ?? null,
        points: points ?? null,
        recurring: recurring ?? false,
        ...passthrough,
      },
      ...(assignee_id
        ? { relationships: { category: { data: { type: 'categories', id: assignee_id } } } }
        : {}),
    },
  };
  return skyfetch('POST', `/api/v3/frames/${frameId()}/chores`, body) as Promise<{ data: SkylightChore }>;
}

export interface UpdateChoreInput {
  completed?: boolean;
  [key: string]: unknown;
}

export async function updateChore(id: string, input: UpdateChoreInput): Promise<{ data: SkylightChore }> {
  const { completed, ...rest } = input;
  const attrs: Record<string, unknown> = { ...rest };
  if (completed !== undefined) {
    attrs.status = completed ? 'completed' : 'pending';
  }
  const body = { data: { type: 'chores', id, attributes: attrs } };
  return skyfetch('PATCH', `/api/v3/chores/${id}`, body) as Promise<{ data: SkylightChore }>;
}

export async function deleteChore(id: string): Promise<void> {
  await skyfetch('DELETE', `/api/v3/chores/${id}`);
}

export async function getFamilyMembers(): Promise<ProfilesResponse> {
  return skyfetch('GET', `/api/v3/frames/${frameId()}/profiles`) as Promise<ProfilesResponse>;
}
