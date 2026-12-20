import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/control.mjs';

cli({
  site: "doubao",
  name: "logout",
  access: "write",
  description: "退出账号 (migrated; logout)",
  browser: false,
  args: [
    {
      "name": "account",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --account"
    },
    {
      "name": "confirm-stop-tasks",
      "type": "boolean",
      "help": "Original adapter parameter --confirm-stop-tasks"
    },
    {
      "name": "exec",
      "type": "boolean",
      "help": "Explicitly execute the operation"
    },
    {
      "name": "allow-untested",
      "type": "boolean",
      "help": "Acknowledge that the migrated write has not been reverified"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "doubao", slug: "logout", positional: null, dispatch: null }),
});
