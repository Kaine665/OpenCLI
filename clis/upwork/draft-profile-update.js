import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/draft_profile_update.mjs';

cli({
  site: "upwork",
  name: "draft-profile-update",
  access: "read",
  description: "准备资料修改草稿 (migrated; draft_profile_update)",
  browser: false,
  args: [
    {
      "name": "file",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --file"
    },
    {
      "name": "account",
      "type": "string",
      "valueRequired": true
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "upwork", slug: "draft_profile_update", positional: null, dispatch: null }),
});
