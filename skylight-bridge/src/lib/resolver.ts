import { getFamilyMembers } from './skylight.js';

export class NotFound extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = 'NotFound';
  }
}

export class AmbiguousMatch extends Error {
  ids: string[];
  constructor(msg: string, ids: string[]) {
    super(msg);
    this.name = 'AmbiguousMatch';
    this.ids = ids;
  }
}

interface CachedMember {
  id: string;
  name: string;
}

let memberCache: CachedMember[] | null = null;
let cacheExpiry = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;

async function getMembers(): Promise<CachedMember[]> {
  const now = Date.now();
  if (memberCache && now < cacheExpiry) return memberCache;
  const response = await getFamilyMembers();
  memberCache = response.data.map(p => ({ id: p.id, name: p.attributes.name }));
  cacheExpiry = now + CACHE_TTL_MS;
  return memberCache;
}

export function invalidateMemberCache(): void {
  memberCache = null;
  cacheExpiry = 0;
}

export async function resolveMemberName(name: string): Promise<string> {
  const members = await getMembers();
  const lower = name.toLowerCase();
  const matches = members.filter(m => m.name.toLowerCase() === lower);
  if (matches.length === 0) throw new NotFound(`No family member found with name "${name}"`);
  if (matches.length > 1) throw new AmbiguousMatch(`Multiple members named "${name}"`, matches.map(m => m.id));
  return matches[0].id;
}

export interface FlatChore {
  id: string;
  title: string;
  assigneeId: string | null;
  completed: boolean;
}

export function resolveChoreByName(chores: FlatChore[], title: string, assigneeId: string | null): string {
  const lower = title.toLowerCase();
  let matches = chores.filter(c => c.title.toLowerCase() === lower);
  if (assigneeId !== null) matches = matches.filter(c => c.assigneeId === assigneeId);
  if (matches.length === 0) throw new NotFound(`No chore found with title "${title}"`);
  if (matches.length > 1) throw new AmbiguousMatch(`Multiple chores with title "${title}"`, matches.map(c => c.id));
  return matches[0].id;
}
