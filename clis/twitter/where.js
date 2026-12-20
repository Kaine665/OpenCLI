import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/where.mjs';

cli({
  site: "twitter",
  name: "where",
  access: "read",
  description: "连接浏览器 (migrated; where)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "x", slug: "where", positional: null, dispatch: null }),
});
