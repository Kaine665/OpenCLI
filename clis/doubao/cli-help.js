import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/inspect.mjs';

cli({
  site: "doubao",
  name: "cli-help",
  access: "read",
  description: "查看原生命令帮助 (migrated; cli_help)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "doubao", slug: "cli_help", positional: null, dispatch: null }),
});
