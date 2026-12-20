import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/publish.mjs';

cli({
  site: "chrome-store",
  name: "publish",
  access: "write",
  description: "提交审核 (migrated; publish)",
  browser: false,
  args: [
    {
      "name": "item",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --item"
    },
    {
      "name": "staged",
      "type": "boolean",
      "help": "Original adapter parameter --staged"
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "chrome", slug: "publish", positional: null, dispatch: null }),
});
