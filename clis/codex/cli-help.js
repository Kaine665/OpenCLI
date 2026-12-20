import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/cli/inspect.mjs';

cli({
  site: "codex",
  name: "cli-help",
  access: "read",
  description: "读取独立 CLI 帮助 (migrated; cli_help)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "codex", slug: "cli_help", positional: null, dispatch: null }),
});
