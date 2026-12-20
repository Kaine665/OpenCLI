import { AsyncLocalStorage } from 'node:async_hooks';
import { format } from 'node:util';

const storage = new AsyncLocalStorage();
export const output = {
  log(...args) { const capture = storage.getStore(); if (capture) capture.lines.push(format(...args)); else console.log(...args); },
  info(...args) { output.log(...args); },
  error(...args) { const capture = storage.getStore(); if (capture) capture.errors.push(format(...args)); else console.error(...args); },
  warn(...args) { output.error(...args); },
};
export async function collect(run) {
  const capture = { lines: [], errors: [] };
  const code = await storage.run(capture, run);
  return { ...capture, code: code ?? 0 };
}
