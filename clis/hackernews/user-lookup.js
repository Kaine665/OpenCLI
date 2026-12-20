import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/user_lookup.mjs';

cli({
  site: "hackernews",
  name: "user-lookup",
  access: "read",
  description: "查询公开用户 (migrated; user_lookup)",
  browser: false,
  args: [
    {
      "name": "user",
      "type": "string",
      "positional": true,
      "required": true,
      "help": "Username or user identifier"
    }
  ],
  strategy: Strategy.PUBLIC,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "hn", slug: "user_lookup", positional: "user", dispatch: null }),
});
