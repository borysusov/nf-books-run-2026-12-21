import { execFileSync } from 'node:child_process';
import { readlinkSync } from 'node:fs';

// Whose server listens on an e2e port (#1). Two worktrees can hash to the same port (`e2e-port.mjs`); then
// `pnpm e2e` must not test the other's build, and `pnpm e2e:stop` must not stop it.

/** The pids listening on `port`; none when nothing listens. */
export function listeners(port) {
  try {
    const out = execFileSync('lsof', ['-t', `-iTCP:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8', stdio: 'pipe' });
    return [...new Set(out.split('\n').filter(Boolean).map(Number))];
  } catch {
    return []; // lsof exits 1 when nothing listens
  }
}

/** The working directory of process `pid` (where `next start` ran), or undefined when it can't be read. */
function processCwd(pid) {
  try {
    return readlinkSync(`/proc/${pid}/cwd`); // Linux
  } catch {
    // macOS: no /proc
  }
  try {
    const out = execFileSync('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], {
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return out
      .split('\n')
      .find((line) => line.startsWith('n'))
      ?.slice(1);
  } catch {
    return undefined;
  }
}

/** The checkout (its top folder) that process `pid` runs in, else its working directory, else undefined. */
export function serverCheckout(pid) {
  const cwd = processCwd(pid);
  if (!cwd) return undefined;
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
  } catch {
    return cwd; // not in a git checkout
  }
}

/**
 * Before a run reuses the server on `port`: throws when it belongs to a checkout other than `checkoutPath`, naming
 * that checkout and saying to set E2E_PORT. Nothing listening, or this checkout's own server, passes.
 */
export function checkE2eServer({ port, checkoutPath }) {
  for (const pid of listeners(port)) {
    const owner = serverCheckout(pid);
    if (owner === checkoutPath) continue;
    throw new Error(
      `Port ${port} is held by a server from another checkout: ${owner ?? 'unknown'} (pid ${pid}). ` +
        `e2e would test that checkout's build. Run with another port, for example E2E_PORT=${port + 1000} pnpm e2e, ` +
        `or stop that server from its own checkout (pnpm e2e:stop there).`,
    );
  }
}

/** Sends SIGTERM to `pid`; returns false, without throwing, when the process has already ended. */
export function stopServer(pid) {
  try {
    process.kill(pid, 'SIGTERM');
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    throw error;
  }
}
