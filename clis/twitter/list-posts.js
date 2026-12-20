import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/list_posts.mjs';

cli({
  site: "twitter",
  name: "list-posts",
  access: "read",
  description: "查看我的推文 (migrated; list_posts)",
  browser: false,
  args: [
    {
      "name": "limit",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --limit"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "x", slug: "list_posts", positional: null, dispatch: null }),
});
