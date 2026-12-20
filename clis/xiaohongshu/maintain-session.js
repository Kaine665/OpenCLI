import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/maintain_session.mjs';

cli({
  site: "xiaohongshu",
  name: "maintain-session",
  access: "write",
  description: "维持与核验登录态 (migrated; maintain_session)",
  browser: false,
  args: [
    {
      "name": "check",
      "type": "boolean",
      "help": "Original adapter parameter --check"
    },
    {
      "name": "allow-untested",
      "type": "boolean",
      "help": "Acknowledge that the migrated write has not been reverified"
    },
    {
      "name": "exec",
      "type": "boolean",
      "help": "Explicitly execute the operation"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "xhs", slug: "maintain_session", positional: null, dispatch: null }),
});
