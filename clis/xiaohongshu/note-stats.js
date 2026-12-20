import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/note_stats.mjs';

cli({
  site: "xiaohongshu",
  name: "note-stats",
  access: "write",
  description: "笔记累计表现 (migrated; note_stats)",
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
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "xhs", slug: "note_stats", positional: null, dispatch: null }),
});
