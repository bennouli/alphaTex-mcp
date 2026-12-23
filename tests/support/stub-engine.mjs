/**
 * Stands in for the engine in the tests of the engine client. The text of a request names what
 * the stub does with it. Every answer carries the id of the process, so that a test can tell a
 * new engine from the old one.
 */

/** A hang ends on its own, so that a test that fails cannot leave a process spinning for ever. */
const HANG_MS = 20_000;

const actions = {
  /** Does not give the event loop back, which is how a runaway parse behaves. */
  hang() {
    const until = Date.now() + HANG_MS;
    while (Date.now() < until);
  },
  exit() {
    process.exit(1);
  },
  refuse() {
    process.send({ ok: false, failure: { code: 'invalid-arguments', message: 'The stub refuses.' } });
  },
};

process.on('message', (request) => {
  const action = actions[request.alphatex];
  if (action) return action();
  const reply = { ok: true, kind: request.kind, report: { pid: process.pid, alphatex: request.alphatex } };
  process.send(reply, () => {
    if (request.alphatex === 'answer, then exit') process.exit(1);
  });
});
