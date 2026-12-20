import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/inspect.mjs';

cli({
  site: "doubao",
  name: "service-status",
  access: "read",
  description: "查询服务状态 (migrated; service_status)",
  browser: false,
  args: [],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "doubao", slug: "service_status", positional: null, dispatch: null }),
});
