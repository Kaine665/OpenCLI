import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
import { auth, envelope, native, options, print, requireSuccess, requireVersion, serviceStatus, version } from '../lib/native.mjs';

export async function run(args, context) {
  options(args);
  const slug = context.ability.slug;
  if (slug === 'cli_version') { print({ version: version() }); return 0; }
  if (slug === 'cli_help') { adapterOutput.log(requireSuccess(native(['--help']), '读取帮助')); return 0; }
  requireVersion(context);
  if (slug === 'whoami' || slug === 'maintain_session') {
    const state = auth(slug === 'maintain_session');
    print(state);
    return state.loggedIn === true ? 0 : 2;
  }
  if (slug === 'list_models') {
    const data = envelope(native(['model', 'list', '--json']), '查询模型', 'model_list').result;
    if (!Array.isArray(data.models) || data.models.some(model => typeof model.id !== 'string' || typeof model.name !== 'string' || !Array.isArray(model.efforts))) throw new Error('模型列表结构不符。');
    print(data);
    return 0;
  }
  const state = serviceStatus();
  print(state);
  return state.running === null ? 1 : 0;
}
