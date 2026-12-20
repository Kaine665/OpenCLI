import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/delete_note.mjs';

cli({
  site: "xiaohongshu",
  name: "upa-delete-note",
  access: "write",
  description: "删除笔记 (migrated; delete_note)",
  browser: false,
  args: [
    {
      "name": "note",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --note"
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "xhs", slug: "delete_note", positional: null, dispatch: null }),
});
