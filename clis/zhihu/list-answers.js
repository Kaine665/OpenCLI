import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/list_answers.mjs';

cli({
  site: "zhihu",
  name: "list-answers",
  access: "read",
  description: "查看我的回答 (migrated; list_answers)",
  browser: false,
  args: [
    {
      "name": "limit",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --limit"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "zhihu", slug: "list_answers", positional: null, dispatch: ["type","answer"] }),
});
