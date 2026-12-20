import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/list_notes.mjs';

cli({
  site: "xiaohongshu",
  name: "list-notes",
  access: "read",
  description: "查看笔记列表 (migrated; list_notes)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "xhs", slug: "list_notes", positional: null, dispatch: null }),
});
