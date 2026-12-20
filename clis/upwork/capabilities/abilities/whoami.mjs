import { printJson, readFreelancer } from '../lib/read.mjs';

export async function run(args) {
  return printJson(await readFreelancer(args, async (_call, account) => ({ authenticated: true, account })));
}
