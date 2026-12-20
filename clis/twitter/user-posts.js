import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/user_posts.mjs';

cli({
  site: "twitter",
  name: "user-posts",
  access: "read",
  description: "用户推文 (migrated; user_posts)",
  browser: false,
  args: [
    {
      "name": "limit",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --limit"
    },
    {
      "name": "id",
      "type": "string",
      "valueRequired": true
    },
    {
      "name": "handle",
      "type": "string",
      "valueRequired": true
    },
    {
      "name": "user",
      "type": "string",
      "positional": true,
      "required": false,
      "help": "Username or user identifier"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "x", slug: "user_posts", positional: "user", dispatch: null }),
});
