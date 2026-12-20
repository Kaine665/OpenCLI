import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/list_posts.mjs';

cli({
  site: "hackernews",
  name: "list-posts",
  access: "read",
  description: "故事列表 (migrated; list_posts)",
  browser: false,
  args: [
    {
      "name": "type",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --type"
    },
    {
      "name": "limit",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --limit"
    }
  ],
  strategy: Strategy.PUBLIC,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "hn", slug: "list_posts", positional: null, dispatch: null }),
});
