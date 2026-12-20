import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/list_comments.mjs';

cli({
  site: "hackernews",
  name: "list-comments",
  access: "read",
  description: "直接子评论列表 (migrated; list_comments)",
  browser: false,
  args: [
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
  strategy: Strategy.PUBLIC,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "hn", slug: "list_comments", positional: null, dispatch: null }),
});
