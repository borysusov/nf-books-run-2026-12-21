import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { checkE2eServer, stopServer } from './e2e-server.mjs';

// A port held by another checkout's server (#1): `pnpm e2e` never tests it and `pnpm e2e:stop` never stops it.
// The checkouts are a throwaway repo with one linked worktree; each "server" is a plain Node HTTP server started
// from inside a checkout, as `next start` runs from its `apps/site`.

const SITE = resolve(import.meta.dirname, '..');
const STOP = join(SITE, 'scripts/e2e-stop.mjs');

let root;
let mainPath;
let worktreePath;
const children = [];

const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.com', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: 'pipe',
  });

beforeAll(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'books-e2e-checkouts-')));
  mainPath = join(root, 'main');
  worktreePath = join(root, 'worktree');
  mkdirSync(mainPath);
  git(mainPath, 'init', '-q');
  git(mainPath, 'commit', '-q', '--allow-empty', '-m', 'empty');
  git(mainPath, 'worktree', 'add', '-q', worktreePath);
  mkdirSync(join(mainPath, 'apps/site'), { recursive: true });
  mkdirSync(join(worktreePath, 'apps/site'), { recursive: true });
});

afterEach(() => {
  for (const child of children.splice(0)) if (child.exitCode === null) child.kill('SIGKILL');
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

/** A server listening on a free port, started with `cwd` as its working directory; resolves once it listens. */
function serve(cwd) {
  const child = spawn(
    process.execPath,
    [
      '-e',
      "const s = require('node:http').createServer((q, r) => r.end('ok')); s.listen(0, () => console.log(s.address().port));",
    ],
    { cwd, stdio: ['ignore', 'pipe', 'inherit'] },
  );
  children.push(child);
  return new Promise((done, fail) => {
    child.stdout.once('data', (data) => done({ child, port: Number(String(data).trim()) }));
    child.once('error', fail);
  });
}

const alive = (child) => {
  try {
    process.kill(child.pid, 0);
    return true;
  } catch {
    return false;
  }
};

const exited = (child) =>
  child.exitCode !== null || child.signalCode !== null
    ? Promise.resolve()
    : new Promise((done) => child.once('exit', () => done()));

/** `pnpm e2e:stop` in this checkout, with its ports set to `port`. */
const e2eStop = (port) =>
  new Promise((done) => {
    const run = spawn(process.execPath, [STOP], { cwd: SITE, env: { ...process.env, E2E_PORT: String(port) } });
    let out = '';
    run.stdout.on('data', (d) => (out += d));
    run.stderr.on('data', (d) => (out += d));
    run.on('exit', (code) => done({ code, out }));
  });

describe('a run of e2e on a port that is already taken', () => {
  it("fails before testing when another checkout's server holds the port, naming that checkout", async () => {
    const { port } = await serve(join(worktreePath, 'apps/site'));
    const run = Promise.resolve().then(() => checkE2eServer({ port, checkoutPath: mainPath }));
    await expect(run).rejects.toThrow(worktreePath);
    await expect(run).rejects.toThrow(/E2E_PORT/);
  });

  it("reuses this checkout's own server on the port, as before", async () => {
    const { port } = await serve(join(worktreePath, 'apps/site'));
    await expect(
      Promise.resolve().then(() => checkE2eServer({ port, checkoutPath: worktreePath })),
    ).resolves.not.toThrow();
  });
});

describe('pnpm e2e:stop', () => {
  it("leaves another checkout's server running, and exits 0", async () => {
    const { child, port } = await serve(join(worktreePath, 'apps/site'));
    const { code } = await e2eStop(port);
    expect(code).toBe(0);
    await new Promise((done) => setTimeout(done, 200));
    expect(alive(child)).toBe(true);
  });

  it("still stops this checkout's own server", async () => {
    const { child, port } = await serve(SITE);
    const { code } = await e2eStop(port);
    expect(code).toBe(0);
    await exited(child);
    expect(alive(child)).toBe(false);
  });

  it('does not throw when the server process has already ended', async () => {
    const { child } = await serve(join(worktreePath, 'apps/site'));
    const { pid } = child;
    child.kill('SIGKILL');
    await exited(child);
    await expect(Promise.resolve().then(() => stopServer(pid))).resolves.not.toThrow();
  });
});
