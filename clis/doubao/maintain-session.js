import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/inspect.mjs';

cli({
  site: "doubao",
  name: "maintain-session",
  access: "read",
  description: "检查持续登录态 (migrated; maintain_session)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "doubao", slug: "maintain_session", positional: null, dispatch: null }),
});
