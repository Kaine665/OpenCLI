import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/maintain_session.mjs';

cli({
  site: "upwork",
  name: "maintain-session",
  access: "read",
  description: "维持与核验授权 (migrated; maintain_session)",
  browser: false,
  args: [
    {
      "name": "refresh",
      "type": "boolean",
      "help": "Original adapter parameter --refresh"
    },
    {
      "name": "account",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --account"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "upwork", slug: "maintain_session", positional: null, dispatch: null }),
});
