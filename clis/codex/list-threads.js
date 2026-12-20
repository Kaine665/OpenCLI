import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/app-server/inspect.mjs';

cli({
  site: "codex",
  name: "list-threads",
  access: "read",
  description: "查询会话列表 (migrated; list_threads)",
  browser: false,
  args: [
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
      "name": "archived",
      "type": "boolean",
      "help": "Original adapter parameter --archived"
    },
    {
      "name": "search",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --search"
    },
    {
      "name": "cwd",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --cwd"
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "codex", slug: "list_threads", positional: null, dispatch: null }),
});
