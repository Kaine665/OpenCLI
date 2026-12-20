import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/whoami.mjs';

cli({
  site: "chrome-store",
  name: "whoami",
  access: "read",
  description: "查登录态与账号概况 (migrated; whoami)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "chrome", slug: "whoami", positional: null, dispatch: null }),
});
