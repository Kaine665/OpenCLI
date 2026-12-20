import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/edit_note.mjs';

cli({
  site: "xiaohongshu",
  name: "edit-note",
  access: "write",
  description: "编辑已发布笔记 (migrated; edit_note)",
  browser: false,
  args: [
    {
      "name": "note",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --note"
    },
    {
      "name": "file",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --file"
    },
    {
      "name": "title",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --title"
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "xhs", slug: "edit_note", positional: null, dispatch: null }),
});
