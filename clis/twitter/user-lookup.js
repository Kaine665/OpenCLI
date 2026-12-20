import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/user_lookup.mjs';

cli({
  site: "twitter",
  name: "user-lookup",
  access: "read",
  description: "用户资料 (migrated; user_lookup)",
  browser: false,
  args: [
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "x", slug: "user_lookup", positional: "user", dispatch: null }),
});
