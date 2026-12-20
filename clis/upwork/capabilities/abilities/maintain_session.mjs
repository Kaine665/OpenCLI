import { printJson, readFreelancer } from '../lib/read.mjs';

export async function run(args) {
  if (args.refresh !== undefined && args.refresh !== true) throw new Error('--refresh 必须为独立开关。');
  const result = await readFreelancer(args, async (_call, account, refresh) => ({ authenticated: true, account, ...(refresh ? { refresh } : {}) }), { refresh: args.refresh === true });
  return printJson(result);
}
