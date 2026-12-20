import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/metrics.mjs';

cli({
  site: "chrome-store",
  name: "metrics",
  access: "read",
  description: "指标 (migrated; metrics)",
  browser: false,
  args: [
    {
      "name": "item",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --item"
    },
    {
      "name": "set",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --set"
    },
    {
      "name": "days",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --days"
    },
    {
      "name": "dimension",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --dimension"
    },
    {
      "name": "channel",
      "type": "string",
      "valueRequired": true
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "chrome", slug: "metrics", positional: null, dispatch: null }),
});
