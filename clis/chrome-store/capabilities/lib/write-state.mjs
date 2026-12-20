export function confirmedItem(status, id) {
  if (!status || typeof status !== 'object' || Array.isArray(status) || status.itemId !== id) return null;
  return status;
}

export function versionHigher(candidate, current) {
  const parse = v => /^\d+(?:\.\d+){0,3}$/.test(String(v)) ? String(v).split('.').map(Number) : null;
  const a = parse(candidate), b = parse(current);
  if (!a || !b || [...a,...b].some(n => !Number.isSafeInteger(n))) return false;
  for (let i = 0; i < 4; i++) {
    const x = a[i] ?? 0, y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}
import { publisherId } from './api.mjs';

export function assertExpectedPublisher(context) {
  const expected = context?.session?.['expected-identity'];
  if (expected && publisherId() !== expected) throw new Error('API 发布商与预期账号不一致。');
}
