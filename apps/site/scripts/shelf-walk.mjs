// The Shelf walk `pnpm frames:check` takes for the Switch cube and the settle measurements (#5): written once, so a
// change to it reaches both.

/** Given n Books: ArrowDown from the first to the last, then ArrowUp back to the first, each key with the Books it
 * Switches between (`at` → `to`, counted from 1). */
export function* shelfWalk(count) {
  for (let at = 1; at < count; at++) yield { key: 'ArrowDown', at, to: at + 1 };
  for (let at = count; at > 1; at--) yield { key: 'ArrowUp', at, to: at - 1 };
}
