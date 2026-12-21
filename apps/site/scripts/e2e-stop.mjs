import { checkout, e2ePort } from './e2e-port.mjs';
import { listeners, serverCheckout, stopServer } from './e2e-server.mjs';

// `pnpm e2e:stop` (#310): stops this checkout's servers on its `e2e` and `e2e:real` ports, and nothing else. A
// server another checkout started on the same port (a hash collision, #1) is left running.
const here = checkout();
let stopped = 0;
for (const port of new Set([e2ePort({ ...here, real: false }), e2ePort({ ...here, real: true })])) {
  for (const pid of listeners(port)) {
    const owner = serverCheckout(pid);
    if (owner !== here.checkoutPath) {
      console.log(
        `Left the server on port ${port} (pid ${pid}) running: it belongs to ${owner ?? 'another checkout'}.`,
      );
      continue;
    }
    if (stopServer(pid)) {
      console.log(`Stopped the e2e server on port ${port} (pid ${pid}).`);
      stopped++;
    } else console.log(`The e2e server on port ${port} (pid ${pid}) had already ended.`);
  }
}
if (!stopped) console.log('No e2e server is running for this worktree.');
