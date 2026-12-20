import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/job_detail.mjs';

cli({
  site: "upwork",
  name: "proposal-requirements",
  access: "read",
  description: "查询投递所需 Connects 和资格 (migrated; proposal_requirements)",
  browser: false,
  args: [
    {
      "name": "account",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --account"
    },
    {
      "name": "id",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --id"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "upwork", slug: "proposal_requirements", positional: null, dispatch: null }),
});
