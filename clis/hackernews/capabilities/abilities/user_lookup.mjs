import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
import { getUser } from '../lib/api.mjs';

export async function run(args) {
  adapterOutput.log(JSON.stringify(await getUser(args._[0]), null, 2));
  return 0;
}
