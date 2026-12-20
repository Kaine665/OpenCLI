import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/inspect.mjs';

cli({
  site: "doubao",
  name: "cli-version",
  access: "read",
  description: "查询客户端版本 (migrated; cli_version)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "doubao", slug: "cli_version", positional: null, dispatch: null }),
});
