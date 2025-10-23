'use strict';

/**
 * Registers best-effort shutdown hooks to flush/close resources.
 *
 * @param {Object} handles
 * @param {() => Promise<void>|void} [handles.flush] - Flush buffered lines.
 * @param {() => Promise<void>|void} [handles.close] - Close writer/streams.
 * @returns {() => void} unsubscribe function
 */
function registerExitHandlers({ flush, close } = {}) {
  const signals = ['SIGINT', 'SIGTERM'];
  const procs = ['beforeExit'];
  const fatal = ['uncaughtException', 'unhandledRejection'];

  let unsubscribed = false;

  async function runCleanup({ code = 0, error = null, fatalEvent = null } = {}) {
    try {
      if (typeof flush === 'function') await flush();
    } catch (e) {
      console.warn('[req-res-logger] flush() on exit failed:', e && e.message);
    }
    try {
      if (typeof close === 'function') await close();
    } catch (e) {
      console.warn('[req-res-logger] close() on exit failed:', e && e.message);
    }

    if (fatalEvent || error) {
      console.error('[req-res-logger] fatal:', fatalEvent || (error && error.stack) || error);
      process.exitCode = 1;
    } else if (typeof code === 'number') {
      process.exitCode = code;
    }
  }

  const sigHandlers = signals.map((sig) => {
    const fn = async () => {
      if (unsubscribed) return;
      await runCleanup({ code: 0 });
      process.exit(); 
    };
    process.on(sig, fn);
    return { sig, fn };
  });

  const procHandlers = procs.map((ev) => {
    const fn = async () => {
      if (unsubscribed) return;
      await runCleanup({ code: 0 });
    };
    process.on(ev, fn);
    return { ev, fn };
  });

  const fatalHandlers = fatal.map((ev) => {
    const fn = async (err) => {
      if (unsubscribed) return;
      await runCleanup({ error: err, fatalEvent: ev });
      process.exit(1);
    };
    process.on(ev, fn);
    return { ev, fn };
  });

  return function unsubscribe() {
    unsubscribed = true;
    sigHandlers.forEach(({ sig, fn }) => process.off(sig, fn));
    procHandlers.forEach(({ ev, fn }) => process.off(ev, fn));
    fatalHandlers.forEach(({ ev, fn }) => process.off(ev, fn));
  };
}

module.exports = { registerExitHandlers };