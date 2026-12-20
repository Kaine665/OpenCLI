import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/maintain_api_auth.mjs';

cli({
  site: "chrome-store",
  name: "maintain-api-auth",
  access: "read",
  description: "维持与核验 API 授权 (migrated; maintain_api_auth)",
  browser: false,
  args: [
    {
      "name": "item",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --item"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "chrome", slug: "maintain_api_auth", positional: null, dispatch: null }),
});
