import { cli, Strategy } from '@jackwener/opencli/registry';
import { executeAbility } from '../_shared/capabilities/execute.mjs';
import { run } from './capabilities/abilities/search_jobs.mjs';

cli({
  site: "upwork",
  name: "search-jobs",
  access: "read",
  description: "搜索职位 (migrated; search_jobs)",
  browser: false,
  args: [
    {
      "name": "rate-max",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --rate-max"
    },
    {
      "name": "rate-min",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --rate-min"
    },
    {
      "name": "budget-max",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --budget-max"
    },
    {
      "name": "budget-min",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --budget-min"
    },
    {
      "name": "client-hires-min",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --client-hires-min"
    },
    {
      "name": "proposals-min",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --proposals-min"
    },
    {
      "name": "location",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --location"
    },
    {
      "name": "experience-level",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --experience-level"
    },
    {
      "name": "subcategory",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --subcategory"
    },
    {
      "name": "account",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --account"
    },
    {
      "name": "query",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --query"
    },
    {
      "name": "title",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --title"
    },
    {
      "name": "skills",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --skills"
    },
    {
      "name": "category",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --category"
    },
    {
      "name": "limit",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --limit"
    },
    {
      "name": "sort",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --sort"
    },
    {
      "name": "job-type",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --job-type"
    },
    {
      "name": "proposals-max",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --proposals-max"
    },
    {
      "name": "verified-payment-only",
      "type": "boolean",
      "help": "Original adapter parameter --verified-payment-only"
    },
    {
      "name": "cursor",
      "type": "string",
      "valueRequired": true,
      "help": "Original adapter parameter --cursor"
    },
    {
      "name": "full-details",
      "type": "boolean",
      "help": "Original adapter parameter --full-details"
    }
  ],
  strategy: Strategy.LOCAL,
  func: async args => executeAbility({ run, args, directory: new URL('./capabilities/', import.meta.url), platform: "upwork", slug: "search_jobs", positional: null, dispatch: null }),
});
