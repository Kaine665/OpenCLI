import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/where.mjs';

cli({
  site: "chrome-store",
  name: "where",
  access: "read",
  description: "查连接 (migrated; where)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "chrome", slug: "where", positional: null, dispatch: null }),
});
