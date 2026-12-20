import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/ratings.mjs';

cli({
  site: "chrome-store",
  name: "ratings",
  access: "read",
  description: "评分 (migrated; ratings)",
  browser: false,
  args: [
    {
      "name": "item",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --item"
    },
    {
      "name": "channel",
      "type": "string",
      "valueRequired": true
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "chrome", slug: "ratings", positional: null, dispatch: null }),
});
