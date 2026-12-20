import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/list_comments.mjs';

cli({
  site: "zhihu",
  name: "list-comments",
  access: "read",
  description: "读评论 (migrated; list_comments)",
  browser: false,
  args: [
    {
      "name": "type",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --type"
    },
    {
      "name": "id",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --id"
    },
    {
      "name": "limit",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --limit"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "zhihu", slug: "list_comments", positional: null, dispatch: null }),
});
