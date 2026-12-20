import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/preview_proposal.mjs';

cli({
  site: "upwork",
  name: "preview-proposal",
  access: "write",
  description: "创建官方投递预览 (migrated; preview_proposal)",
  browser: false,
  args: [
    {
      "name": "file",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --file"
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
    },
    {
      "name": "account",
      "type": "string",
      "valueRequired": true
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "upwork", slug: "preview_proposal", positional: null, dispatch: null }),
});
