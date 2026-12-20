import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
export const readYaml = path => parse(readFileSync(path, 'utf8'));
