import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/list_items.mjs';

cli({
  site: "chrome-store",
  name: "list-items",
  access: "read",
  description: "条目列表 (migrated; list_items)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "chrome", slug: "list_items", positional: null, dispatch: null }),
});
