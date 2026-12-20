import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/item_stats.mjs';

cli({
  site: "zhihu",
  name: "item-stats",
  access: "read",
  description: "单篇数据 (migrated; item_stats)",
  browser: false,
  args: [
    {
      "name": "type",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --type"
    },
    {
      "name": "id",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --id"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "zhihu", slug: "item_stats", positional: null, dispatch: null }),
});
