import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/list_articles.mjs';

cli({
  site: "zhihu",
  name: "list-articles",
  access: "read",
  description: "查看我的文章 (migrated; list_articles)",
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "zhihu", slug: "list_articles", positional: null, dispatch: ["type","article"] }),
});
