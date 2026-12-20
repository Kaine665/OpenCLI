import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
import { getItem, limit } from '../lib/api.mjs';

export async function run(args) {
  const count = limit(args.limit);
  const parent = await getItem(args.id);
  const comments = [];
  for (const id of (parent.kids ?? []).slice(0, count)) comments.push(await getItem(id));
  adapterOutput.log(JSON.stringify(comments, null, 2));
  return 0;
}
