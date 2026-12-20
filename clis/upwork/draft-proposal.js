import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/draft_proposal.mjs';

cli({
  site: "upwork",
  name: "draft-proposal",
  access: "read",
  description: "准备投递草稿 (migrated; draft_proposal)",
  browser: false,
  args: [
    {
      "name": "account",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --account"
    },
    {
      "name": "file",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --file"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "upwork", slug: "draft_proposal", positional: null, dispatch: null }),
});
