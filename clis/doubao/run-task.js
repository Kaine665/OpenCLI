import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/task.mjs';

cli({
  site: "doubao",
  name: "run-task",
  access: "write",
  description: "执行单次任务 (migrated; run_task)",
  browser: false,
  args: [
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
      "name": "effort",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --effort"
    },
    {
      "name": "permission-mode",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --permission-mode"
    },
    {
      "name": "account",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --account"
    },
    {
      "name": "timeout",
      "type": "string",
      "default": "900",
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "doubao", slug: "run_task", positional: null, dispatch: null }),
});
