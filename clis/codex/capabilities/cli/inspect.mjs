import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
import { options, print } from '../lib/input.mjs';
import { authStatus, native, requireVersion, version } from './native.mjs';

export async function run(args, context) {
  options(args);
  if(context.ability.slug==='cli_version'){print({version:version()});return 0;}
  if(context.ability.slug==='cli_help'){
    const result=native(['--help']);
    if(result.code!==0)throw new Error('CLI 帮助读取失败。');
    adapterOutput.log(result.stdout);return 0;
  }
  requireVersion(context);
  const state=authStatus();print(state);return state.loggedIn?0:2;
}
