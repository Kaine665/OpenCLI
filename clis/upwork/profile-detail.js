import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/profile_detail.mjs';

cli({
  site: "upwork",
  name: "profile-detail",
  access: "read",
  description: "查询自己的个人资料 (migrated; profile_detail)",
  browser: false,
  args: [
    {
      "name": "account",
      "type": "string",
      "valueRequired": true
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "upwork", slug: "profile_detail", positional: null, dispatch: null }),
});
