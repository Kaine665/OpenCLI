import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/whoami.mjs';

cli({
  site: "upwork",
  name: "upa-whoami",
  access: "read",
  description: "查询登录账号与身份 (migrated; whoami)",
  browser: false,
  args: [
    {
      "name": "account",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --account"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "upwork", slug: "whoami", positional: null, dispatch: null }),
});
