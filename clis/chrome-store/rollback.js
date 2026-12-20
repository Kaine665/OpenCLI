import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/rollback.mjs';

cli({
  site: "chrome-store",
  name: "rollback",
  access: "write",
  description: "回滚版本 (migrated; rollback)",
  browser: false,
  args: [
    {
      "name": "item",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --item"
    },
    {
      "name": "version",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --version"
    },
    {
      "name": "new-version",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --new-version"
    },
    {
      "name": "reason",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --reason"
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "chrome", slug: "rollback", positional: null, dispatch: null }),
});
