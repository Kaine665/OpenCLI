import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/list_api_tools.mjs';

cli({
  site: "upwork",
  name: "list-api-tools",
  access: "read",
  description: "查询已授权工具及参数 (migrated; list_api_tools)",
  browser: false,
  args: [
    {
      "name": "allow-untested",
      "type": "boolean",
      "help": "Original adapter parameter --allow-untested"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "upwork", slug: "list_api_tools", positional: null, dispatch: null }),
});
