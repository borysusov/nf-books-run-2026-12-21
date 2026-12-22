import { describe, expect, it } from 'vitest';
import { MOTIONS, motionHeading } from './frames-headings.mjs';
import { report } from './frames-report.mjs';

// `pnpm frames:check` (#13): `report(before, after, { base, head })` pairs `main`'s measurements with the branch's,
// each as `measure()` returns them:
//   { motions: { [motion]: { [size]: [runs of Book 1, runs of Book 2, …] } },
//     cubes: { [size]: { [pair]: runs } },
//     settle: { [step]: { moved, changed } } }
// (a run is `{ longest, stalls }`), and returns `{ lines, exitCode }`: the lines the check prints, every section's
// heading and rows, and the exit status it ends with. A row that one side has no runs for is printed with
// "missing on branch" or "missing on main", and any such row makes the exit status non-zero.

const SIZES = ['desktop', 'phone'];
const run = (longest = 17, stalls = 0) => ({ longest, stalls });
const runs = () => [run(17), run(18), run(17)];

/** A full measurement of `books` Books: every motion, size, pair and settle step has its numbers. */
const measured = (books = 2) => {
  const pairs = [];
  for (let i = 1; i < books; i++) pairs.push(`${i}→${i + 1}`);
  for (let i = books; i > 1; i--) pairs.push(`${i}→${i - 1}`);
  const motions = {};
  for (const motion of Object.keys(MOTIONS))
    motions[motion] = Object.fromEntries(SIZES.map((size) => [size, Array.from({ length: books }, runs)]));
  const cubes = Object.fromEntries(SIZES.map((size) => [size, Object.fromEntries(pairs.map((p) => [p, runs()]))]));
  const settle = {};
  for (const locale of ['en', 'be', 'ru', 'pl'])
    for (const p of pairs) settle[`${locale} ${p}`] = { moved: 0, changed: 0 };
  return { motions, cubes, settle };
};

const NAMES = { base: 'aaaaaaa', head: 'bbbbbbb' };
const printed = (before, after) => {
  const { lines, exitCode } = report(before, after, NAMES);
  return { lines: lines.join('\n').split('\n'), exitCode };
};

/** The rows under the heading that starts with `title`, up to the next heading (a line not indented). */
const section = (lines, title) => {
  const at = lines.findIndex((l) => l.startsWith(title));
  expect(at, `a heading starting with "${title}"`).toBeGreaterThanOrEqual(0);
  const rows = [];
  for (const l of lines.slice(at + 1)) {
    if (l.trim() && !/^\s/.test(l)) break;
    if (l.trim()) rows.push(l);
  }
  return rows;
};

const CUBE = 'Switch cube';
const SETTLE = 'Switch: the settled cube face';
const row = (rows, re) => rows.find((l) => re.test(l));

describe('report: a row with no runs on the branch', () => {
  it('prints a Switch cube pair the branch has no runs for as "missing on branch"', () => {
    const before = measured();
    const after = measured();
    delete after.cubes.desktop['1→2'];
    delete after.cubes.phone; // a whole size missing
    const { lines } = printed(before, after);
    const rows = section(lines, CUBE);
    expect(row(rows, /desktop\s+Books 1→2/)).toMatch(/missing on branch/);
    expect(row(rows, /desktop\s+Books 2→1/)).not.toMatch(/missing/);
    expect(row(rows, /phone\s+Books 1→2/)).toMatch(/missing on branch/);
    expect(row(rows, /phone\s+Books 2→1/)).toMatch(/missing on branch/);
  });

  it('prints a settle step the branch has no numbers for as "missing on branch", not NaN', () => {
    const before = measured();
    const after = measured();
    delete after.settle['be 2→1'];
    const { lines } = printed(before, after);
    const rows = section(lines, SETTLE);
    const missing = row(rows, /be 2→1/);
    expect(missing).toMatch(/missing on branch/);
    expect(missing).not.toMatch(/NaN/);
    expect(row(rows, /be 1→2/)).not.toMatch(/missing/);
  });

  it('prints a motion row whose Book or size the branch has no runs for as "missing on branch", without a crash', () => {
    const before = measured();
    const after = measured();
    after.motions.cover.phone.pop(); // Book 2 missing at one size
    delete after.motions.opening.desktop; // a whole size missing
    const { lines } = printed(before, after);
    const cover = section(lines, motionHeading('cover'));
    expect(row(cover, /phone\s+Book 2\b/)).toMatch(/missing on branch/);
    expect(row(cover, /phone\s+Book 1\b/)).not.toMatch(/missing/);
    const opening = section(lines, motionHeading('opening'));
    expect(row(opening, /desktop\s+Book 1\b/)).toMatch(/missing on branch/);
    expect(row(opening, /desktop\s+Book 2\b/)).toMatch(/missing on branch/);
    expect(row(opening, /phone\s+Book 1\b/)).not.toMatch(/missing/);
  });
});

describe('report: a row present only on the branch', () => {
  it('prints a Switch cube pair only the branch has, marked "missing on main"', () => {
    const before = measured(2);
    const after = measured(3);
    const rows = section(printed(before, after).lines, CUBE);
    expect(row(rows, /desktop\s+Books 2→3/)).toMatch(/missing on main/);
    expect(row(rows, /phone\s+Books 3→2/)).toMatch(/missing on main/);
    expect(row(rows, /desktop\s+Books 1→2/)).not.toMatch(/missing/);
  });

  it('prints a settle step only the branch has, marked "missing on main"', () => {
    const before = measured(2);
    const after = measured(3);
    const rows = section(printed(before, after).lines, SETTLE);
    expect(row(rows, /en 2→3/)).toMatch(/missing on main/);
    expect(row(rows, /pl 3→2/)).toMatch(/missing on main/);
    expect(row(rows, /en 1→2/)).not.toMatch(/missing/);
  });

  it('prints a motion row for a Book only the branch has, marked "missing on main"', () => {
    const before = measured(2);
    const after = measured(3);
    const rows = section(printed(before, after).lines, motionHeading('forward'));
    expect(row(rows, /desktop\s+Book 3\b/)).toMatch(/missing on main/);
    expect(row(rows, /phone\s+Book 3\b/)).toMatch(/missing on main/);
    expect(row(rows, /desktop\s+Book 2\b/)).not.toMatch(/missing/);
  });
});

describe('report: the exit status', () => {
  const headings = [...Object.keys(MOTIONS).map(motionHeading), CUBE, SETTLE];

  it('exits 0 when both sides have every row', () => {
    const { lines, exitCode } = printed(measured(), measured());
    expect(exitCode).toBe(0);
    for (const h of headings) expect(lines.some((l) => l.startsWith(h))).toBe(true);
    expect(lines.join('\n')).not.toMatch(/missing on/);
  });

  it('exits non-zero when a row is missing on the branch, after printing every section', () => {
    const before = measured();
    const after = measured();
    after.motions.opening.desktop.pop(); // in the first section printed
    const { lines, exitCode } = printed(before, after);
    expect(exitCode).not.toBe(0);
    for (const h of headings) expect(section(lines, h).length).toBeGreaterThan(0);
    expect(row(section(lines, SETTLE), /pl 2→1/)).toBeDefined();
  });

  it('exits non-zero when a row is missing on main, after printing every section', () => {
    const before = measured();
    const after = measured();
    after.cubes.phone['2→3'] = runs(); // a pair only the branch measured
    const { lines, exitCode } = printed(before, after);
    expect(exitCode).not.toBe(0);
    for (const h of headings) expect(section(lines, h).length).toBeGreaterThan(0);
    expect(row(section(lines, SETTLE), /pl 2→1/)).toBeDefined();
  });
});
