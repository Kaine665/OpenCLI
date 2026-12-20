import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/status.mjs';

cli({
  site: "chrome-store",
  name: "status",
  access: "read",
  description: "审核与发布状态 (migrated; status)",
  browser: false,
  args: [
    {
      "name": "item",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --item"
    },
    {
      "name": "channel",
      "type": "string",
      "valueRequired": true
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "chrome", slug: "status", positional: null, dispatch: null }),
});
