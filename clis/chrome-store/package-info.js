import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/package_info.mjs';

cli({
  site: "chrome-store",
  name: "package-info",
  access: "read",
  description: "文件包 (migrated; package_info)",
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "chrome", slug: "package_info", positional: null, dispatch: null }),
});
