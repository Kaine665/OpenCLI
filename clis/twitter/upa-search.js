import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/search.mjs';

cli({
  site: "twitter",
  name: "upa-search",
  access: "write",
  description: "搜索推文 (migrated; search)",
  browser: false,
  args: [
    {
      "name": "keyword",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --keyword"
    },
    {
      "name": "limit",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --limit"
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "x", slug: "search", positional: null, dispatch: null }),
});
