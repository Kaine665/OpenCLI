import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
import { getFeed } from '../lib/api.mjs';

export async function run(args) {
  adapterOutput.log(JSON.stringify(await getFeed(args.type ?? 'top', args.limit), null, 2));
  return 0;
}
