import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/app-server/inspect.mjs';

cli({
  site: "codex",
  name: "app-server-version",
  access: "read",
  description: "读取桌面 App Server 版本 (migrated; app_server_version)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "codex", slug: "app_server_version", positional: null, dispatch: null }),
});
