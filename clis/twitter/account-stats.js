import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/account_stats.mjs';

cli({
  site: "twitter",
  name: "account-stats",
  access: "read",
  description: "账号数据 (migrated; account_stats)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "x", slug: "account_stats", positional: null, dispatch: null }),
});
