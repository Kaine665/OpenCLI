import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/app-server/inspect.mjs';

cli({
  site: "codex",
  name: "list-items",
  access: "read",
  description: "读取会话条目 (migrated; list_items)",
  browser: false,
  args: [
    {
      "name": "thread",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --thread"
    },
    {
      "name": "turn",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --turn"
    },
    {
      "name": "limit",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --limit"
    },
    {
      "name": "cursor",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --cursor"
    },
    {
      "name": "transport",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --transport"
    },
    {
      "name": "socket",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --socket"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "codex", slug: "list_items", positional: null, dispatch: null }),
});
