import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/profile_highlights.mjs';

cli({
  site: "upwork",
  name: "profile-highlights",
  access: "read",
  description: "查询个人资料亮点 (migrated; profile_highlights)",
  browser: false,
  args: [
    {
      "name": "state",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --state"
    },
    {
      "name": "page",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --page"
    },
    {
      "name": "account",
      "type": "string",
      "valueRequired": true
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "upwork", slug: "profile_highlights", positional: null, dispatch: null }),
});
