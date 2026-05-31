import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  resolveChoreByName,
  resolveMemberName,
  invalidateMemberCache,
  NotFound,
  AmbiguousMatch,
  type FlatChore,
} from '../lib/resolver.js';

vi.mock('../lib/skylight.js', () => ({
  getFamilyMembers: vi.fn(),
}));

import * as skylight from '../lib/skylight.js';

const MEMBERS = {
  data: [
    { id: 'u1', type: 'profiles', attributes: { name: 'Phil' } },
    { id: 'u2', type: 'profiles', attributes: { name: 'Alice' } },
  ],
};

const CHORES: FlatChore[] = [
  { id: '1', title: 'Take out trash', assigneeId: 'u1', completed: false },
  { id: '2', title: 'Mow lawn', assigneeId: 'u2', completed: true },
  { id: '3', title: 'Take out trash', assigneeId: 'u2', completed: false },
];

// ---------------------------------------------------------------------------
// resolveChoreByName — pure synchronous logic, no mocking needed
// ---------------------------------------------------------------------------

describe('resolveChoreByName', () => {
  it('finds a unique title match', () => {
    expect(resolveChoreByName(CHORES, 'Mow lawn', null)).toBe('2');
  });

  it('is case-insensitive', () => {
    expect(resolveChoreByName(CHORES, 'MOW LAWN', null)).toBe('2');
  });

  it('throws NotFound when no title matches', () => {
    expect(() => resolveChoreByName(CHORES, 'Dishes', null)).toThrow(NotFound);
  });

  it('throws AmbiguousMatch with all matched IDs when multiple titles match', () => {
    let caught: AmbiguousMatch | null = null;
    try {
      resolveChoreByName(CHORES, 'Take out trash', null);
    } catch (err) {
      caught = err as AmbiguousMatch;
    }
    expect(caught).toBeInstanceOf(AmbiguousMatch);
    expect(caught!.ids).toEqual(['1', '3']);
  });

  it('filters by assigneeId to resolve duplicate titles', () => {
    expect(resolveChoreByName(CHORES, 'Take out trash', 'u1')).toBe('1');
    expect(resolveChoreByName(CHORES, 'Take out trash', 'u2')).toBe('3');
  });

  it('throws NotFound when assignee filter leaves no matches', () => {
    expect(() => resolveChoreByName(CHORES, 'Mow lawn', 'u1')).toThrow(NotFound);
  });
});

// ---------------------------------------------------------------------------
// resolveMemberName — calls skylight.getFamilyMembers (mocked)
// ---------------------------------------------------------------------------

describe('resolveMemberName', () => {
  beforeEach(() => {
    invalidateMemberCache();
    vi.clearAllMocks();
    vi.mocked(skylight.getFamilyMembers).mockResolvedValue(MEMBERS as never);
  });

  it('resolves a name to an ID', async () => {
    expect(await resolveMemberName('Phil')).toBe('u1');
  });

  it('is case-insensitive', async () => {
    expect(await resolveMemberName('alice')).toBe('u2');
    expect(await resolveMemberName('PHIL')).toBe('u1');
  });

  it('throws NotFound for an unknown name', async () => {
    await expect(resolveMemberName('Bob')).rejects.toThrow(NotFound);
  });

  it('caches the member list across multiple calls', async () => {
    await resolveMemberName('Phil');
    await resolveMemberName('Alice');
    expect(vi.mocked(skylight.getFamilyMembers)).toHaveBeenCalledTimes(1);
  });

  it('re-fetches after cache is invalidated', async () => {
    await resolveMemberName('Phil');
    invalidateMemberCache();
    await resolveMemberName('Phil');
    expect(vi.mocked(skylight.getFamilyMembers)).toHaveBeenCalledTimes(2);
  });
});
