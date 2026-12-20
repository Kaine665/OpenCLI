import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/app-server/manage.mjs';

cli({
  site: "codex",
  name: "fork-thread",
  access: "write",
  description: "分叉保存会话 (migrated; fork_thread)",
  browser: false,
  args: [
    {
      "name": "thread",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --thread"
    },
    {
      "name": "confirm-idle",
      "type": "boolean",
      "help": "Original adapter parameter --confirm-idle"
    },
    {
      "name": "account",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --account"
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "codex", slug: "fork_thread", positional: null, dispatch: null }),
});
