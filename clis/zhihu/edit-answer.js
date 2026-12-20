import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/edit_answer.mjs';

cli({
  site: "zhihu",
  name: "edit-answer",
  access: "write",
  description: "修改回答 (migrated; edit_answer)",
  browser: false,
  args: [
    {
      "name": "id",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --id"
    },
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
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "zhihu", slug: "edit_answer", positional: null, dispatch: ["type","answer"] }),
});
