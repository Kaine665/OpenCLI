import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/post_stats.mjs';

cli({
  site: "twitter",
  name: "post-stats",
  access: "read",
  description: "单帖数据 (migrated; post_stats)",
  browser: false,
  args: [
    {
      "name": "id",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --id"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "x", slug: "post_stats", positional: null, dispatch: null }),
});
