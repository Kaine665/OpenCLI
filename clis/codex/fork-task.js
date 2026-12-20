import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/cli/task.mjs';

cli({
  site: "codex",
  name: "fork-task",
  access: "write",
  description: "通过 CLI 分叉并执行任务 (migrated; fork_task)",
  browser: false,
  args: [
    {
      "name": "thread",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --thread"
    },
    {
      "name": "prompt",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --prompt"
    },
    {
      "name": "prompt-file",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --prompt-file"
    },
    {
      "name": "workspace",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --workspace"
    },
    {
      "name": "model",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --model"
    },
    {
      "name": "sandbox",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --sandbox"
    },
    {
      "name": "timeout",
      "type": "string",
      "default": "300",
      "valueRequired": true,
      "help": "Original adapter parameter --timeout"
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "codex", slug: "fork_task", positional: null, dispatch: null }),
});
