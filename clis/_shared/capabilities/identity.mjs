import { existsSync, readFileSync } from 'node:fs';
import { dataPath } from './data-paths.mjs';

export function expectedIdentity(platform) {
  const file = dataPath('opencli-accounts.json');
  const accounts = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  return process.env['OPENCLI_' + platform.toUpperCase() + '_IDENTITY'] || accounts[platform];
}
