import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/cli/inspect.mjs';

cli({
  site: "codex",
  name: "cli-auth-status",
  access: "read",
  description: "检查独立 CLI 登录状态 (migrated; cli_auth_status)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "codex", slug: "cli_auth_status", positional: null, dispatch: null }),
});
