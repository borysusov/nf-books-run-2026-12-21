// What `pnpm frames:check` prints (#13): `main`'s measurements paired with the branch's, row by row, in every section,
// and the exit status it ends with. Each side is as `measure()` returns it:
//   { motions: { [motion]: { [size]: [runs of Book 1, runs of Book 2, …] } },
//     cubes: { [size]: { [pair]: runs } },
//     settle: { [step]: { moved, changed } } }
// A row that one side has no runs for is printed as "missing on branch" or "missing on main", and makes the check
// fail once every section is printed: a comparison that skips a row can pass any change (ADR-0009).
import { FRAMES, MOTIONS, RUNS, motionHeading, recorded } from './frames-headings.mjs';
import { regressed, throttled } from './regression.mjs';

export const STALL = 25; // ms: a rAF gap longer than this is a dropped frame the eye sees

/** The keys of both objects: `main`'s in its order, then those only the branch has. */
const keys = (main = {}, branch = {}) => [...new Set([...Object.keys(main), ...Object.keys(branch)])];

/** Which side has no runs for a row, or '' when both have them. */
const missing = (main, branch) => (!main?.length ? 'missing on main' : !branch?.length ? 'missing on branch' : '');

/** Every compared section of runs: a title, the frames one run recorded, and rows `{ label, main, branch }`. */
function sections(before, after) {
  return [
    ...Object.keys(MOTIONS).map((motion) => {
      const [b, a] = [before.motions?.[motion] ?? {}, after.motions?.[motion] ?? {}];
      return {
        title: motionHeading(motion),
        frames: recorded(motion),
        rows: keys(b, a).flatMap((size) => {
          const count = Math.max(b[size]?.length ?? 0, a[size]?.length ?? 0);
          return Array.from({ length: count }, (_, i) => ({
            label: `${size.padEnd(7)} Book ${i + 1}`,
            main: b[size]?.[i] ?? [],
            branch: a[size]?.[i] ?? [],
          }));
        }),
      };
    }),
    {
      title: `Switch cube: ArrowDown down the Shelf, then ArrowUp back; rAF gaps over ${FRAMES} frames, ${RUNS} runs per pair`,
      frames: FRAMES,
      rows: keys(before.cubes, after.cubes).flatMap((size) => {
        const [b, a] = [before.cubes?.[size] ?? {}, after.cubes?.[size] ?? {}];
        return keys(b, a).map((pair) => ({
          label: `${size.padEnd(7)} Books ${pair}`,
          main: b[pair] ?? [],
          branch: a[pair] ?? [],
        }));
      }),
    },
  ];
}

const runs = (rs, key) => rs.map((r) => r[key]).join(' ');

/** The lines `frames:check` prints for `before` (`main`) against `after` (the branch), and its exit status. */
export function report(before, after, { base, head }) {
  const lines = [];
  const all = sections(before, after);

  // ADR-0009: when `main` itself drops most frames, the Mac was throttled or busy, and no comparison counts
  const busy = all.flatMap(({ title, frames, rows }) =>
    rows.filter((r) => r.main.length && throttled(r.main, frames)).map((r) => ({ title, frames, ...r })),
  );
  if (busy.length) {
    lines.push(
      `\nThe Mac was throttled or busy: ${base}'s median run dropped most frames, so these numbers don't count.`,
    );
    for (const { title, frames, label, main } of busy)
      lines.push(`  ${title.split(':')[0]}  ${label}  frames > ${STALL} ms of ${frames}: ${runs(main, 'stalls')}`);
    lines.push('Run it again with nothing else building.');
    return { lines, exitCode: 1 };
  }

  let gaps = 0;
  for (const { title, rows } of all) {
    lines.push(`\n${title} (${base} | ${head})`);
    for (const { label, main: rs, branch: as } of rows) {
      const gap = missing(rs, as);
      if (gap) gaps++;
      const mark = gap ? `  ← ${gap}` : regressed(rs, as) ? '  ← worse' : '';
      lines.push(
        `  ${label}  longest ms ${runs(rs, 'longest').padEnd(12)} | ${runs(as, 'longest').padEnd(12)}  frames > ${STALL} ms ${runs(rs, 'stalls').padEnd(6)} | ${runs(as, 'stalls')}${mark}`,
      );
    }
  }

  lines.push(
    `\nSwitch: the settled cube face against the curl that takes over, desktop (${base} | ${head}); pass = 0 px`,
  );
  for (const step of keys(before.settle, after.settle)) {
    const [b, a] = [before.settle?.[step], after.settle?.[step]];
    const gap = !b ? 'missing on main' : !a ? 'missing on branch' : '';
    if (gap) gaps++;
    const show = (s, key) => (s ? String(s[key]) : '-');
    const mark = gap ? `  ← ${gap}` : a.moved > b.moved ? '  ← worse' : '';
    lines.push(
      `  ${step.padEnd(8)} Book moved px ${show(b, 'moved').padEnd(4)} | ${show(a, 'moved').padEnd(4)}  pixels changed ${show(b, 'changed').padEnd(7)} | ${show(a, 'changed')}${mark}`,
    );
  }

  if (gaps) {
    lines.push(
      `\n${gaps} row${gaps === 1 ? '' : 's'} measured on one side only, so the comparison doesn't count. Run it again with the same Books on both.`,
    );
    return { lines, exitCode: 1 };
  }
  return { lines, exitCode: 0 };
}
