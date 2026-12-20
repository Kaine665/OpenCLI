import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/whoami.mjs';

cli({
  site: "xiaohongshu",
  name: "upa-whoami",
  access: "read",
  description: "查登录态 (migrated; whoami)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "xhs", slug: "whoami", positional: null, dispatch: null }),
});
