import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/publish.mjs';

cli({
  site: "twitter",
  name: "publish",
  access: "write",
  description: "发布推文 (migrated; publish)",
  browser: false,
  args: [
    {
      "name": "text",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --text"
    },
    {
      "name": "file",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --file"
    },
    {
      "name": "images",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --images"
    },
    {
      "name": "exec",
      "type": "boolean",
      "help": "Explicitly execute the operation"
    },
    {
      "name": "allow-untested",
      "type": "boolean",
      "help": "Acknowledge that the migrated write has not been reverified"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "x", slug: "publish", positional: null, dispatch: null }),
});
