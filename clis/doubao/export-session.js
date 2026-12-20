import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/sessions.mjs';

cli({
  site: "doubao",
  name: "export-session",
  access: "read",
  description: "导出指定会话历史 (migrated; export_session)",
  browser: false,
  args: [
    {
      "name": "session",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --session"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "doubao", slug: "export_session", positional: null, dispatch: null }),
});
