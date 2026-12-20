import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
import { getItem } from '../lib/api.mjs';

export async function run(args) {
  adapterOutput.log(JSON.stringify(await getItem(args.id), null, 2));
  return 0;
}
