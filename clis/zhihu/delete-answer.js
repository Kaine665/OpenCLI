import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/delete_answer.mjs';

cli({
  site: "zhihu",
  name: "delete-answer",
  access: "write",
  description: "删除回答 (migrated; delete_answer)",
  browser: false,
  args: [
    {
      "name": "id",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --id"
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "zhihu", slug: "delete_answer", positional: null, dispatch: ["type","answer"] }),
});
