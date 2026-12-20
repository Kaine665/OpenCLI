import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/publish_answer.mjs';

cli({
  site: "zhihu",
  name: "publish-answer",
  access: "write",
  description: "发布回答 (migrated; publish_answer)",
  browser: false,
  args: [
    {
      "name": "question",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --question"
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
      "name": "columns",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --columns"
    },
    {
      "name": "allow-untested",
      "type": "boolean",
      "help": "Acknowledge that the migrated write has not been reverified"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "zhihu", slug: "publish_answer", positional: null, dispatch: ["type","answer"] }),
});
