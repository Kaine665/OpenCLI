import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/save_answer_draft.mjs';

cli({
  site: "zhihu",
  name: "save-answer-draft",
  access: "write",
  description: "存回答草稿 (migrated; save_answer_draft)",
  browser: false,
  args: [
    {
      "name": "question",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --question"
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "zhihu", slug: "save_answer_draft", positional: null, dispatch: ["type","answer"] }),
});
