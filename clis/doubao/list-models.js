import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/inspect.mjs';

cli({
  site: "doubao",
  name: "list-models",
  access: "read",
  description: "列出可用模型 (migrated; list_models)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "doubao", slug: "list_models", positional: null, dispatch: null }),
});
