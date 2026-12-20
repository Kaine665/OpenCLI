import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/sessions.mjs';

cli({
  site: "doubao",
  name: "list-sessions",
  access: "read",
  description: "列出未归档会话 (migrated; list_sessions)",
  browser: false,
  args: [
    {
      "name": "limit",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --limit"
    },
    {
      "name": "all",
      "type": "boolean",
      "help": "Original adapter parameter --all"
    },
    {
      "name": "cursor",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --cursor"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "doubao", slug: "list_sessions", positional: null, dispatch: null }),
});
