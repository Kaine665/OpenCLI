import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/post_detail.mjs';

cli({
  site: "hackernews",
  name: "post-detail",
  access: "read",
  description: "条目详情 (migrated; post_detail)",
  browser: false,
  args: [
    {
      "name": "id",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --id"
    }
  ],
  strategy: Strategy.PUBLIC,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "hn", slug: "post_detail", positional: null, dispatch: null }),
});
