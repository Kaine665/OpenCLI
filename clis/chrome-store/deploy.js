import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/deploy.mjs';

cli({
  site: "chrome-store",
  name: "deploy",
  access: "write",
  description: "灰度百分比 (migrated; deploy)",
  browser: false,
  args: [
    {
      "name": "item",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --item"
    },
    {
      "name": "percent",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --percent"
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "chrome", slug: "deploy", positional: null, dispatch: null }),
});
