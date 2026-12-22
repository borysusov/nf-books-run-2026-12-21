import { describe, expect, it } from 'vitest';
import { shelfWalk } from './shelf-walk.mjs';

// `pnpm frames:check` (#5): the Shelf walk the Switch cube and the settle measurements share. Given n Books it goes
// ArrowDown from the first Book to the last, then ArrowUp back to the first, each key with the Books it Switches
// between (`at` → `to`, counted from 1).

describe('shelfWalk', () => {
  it('yields ArrowDown n−1 times, then ArrowUp n−1 times, each with its at → to pair', () => {
    expect([...shelfWalk(4)]).toEqual([
      { key: 'ArrowDown', at: 1, to: 2 },
      { key: 'ArrowDown', at: 2, to: 3 },
      { key: 'ArrowDown', at: 3, to: 4 },
      { key: 'ArrowUp', at: 4, to: 3 },
      { key: 'ArrowUp', at: 3, to: 2 },
      { key: 'ArrowUp', at: 2, to: 1 },
    ]);
  });
});
