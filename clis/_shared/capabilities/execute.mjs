import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readYaml } from './registry.mjs';
import { expectedIdentity } from './identity.mjs';
import { CliError } from '@jackwener/opencli/errors';
import { collect } from './output.mjs';
import { maintainSession } from './session.mjs';

export async function executeAbility({ run, args, directory, platform, slug, positional, dispatch }) {
  const pathname = fileURLToPath(directory);
  const doc = readYaml(join(pathname, 'abilities.yaml'));
  const registry = readYaml(join(pathname, 'implementations.yaml'));
  const table = new Map(doc.categories.flatMap(category => category.abilities.map(ability => [ability.slug, { ...ability, category: category.name }])));
  const ability = table.get(slug);
  if (!ability?.using) throw new Error('Capability is not implemented: ' + slug);
  const implementation = registry.implementations[ability.implementation];
  const readOnly = ability.effect === 'read-only' || (!ability.effect && ability.risk === 'none');
  const values = { _: [] };
  if (['chrome', 'x', 'xhs', 'zhihu'].includes(platform) && slug === 'whoami') values.json = true;
  for (const [name,value] of Object.entries(args)) if (!name.startsWith('__opencli') && value !== undefined && value !== false) values[name] = value;
  if (positional) { values._.push(values[positional]); delete values[positional]; }
  if (dispatch) values[dispatch[0]] = dispatch[1];
  const session = doc.session && { ...doc.session };
  if (session) {
    session['expected-identity'] = expectedIdentity(platform);
  }
  const context = { ability, table, implementation, platform, directory: pathname, session };
  context.checkIdentity = async () => {
    const who = table.get('whoami');
    const module = await import(new URL(registry.implementations[who.implementation].file, directory));
    const result = await collect(() => module.run({ _: [], json: true }, { ...context, ability: who }));
    if (result.code !== 0) throw new Error(result.errors.join('\n') || 'Identity check failed');
    const identity = JSON.parse(result.lines.join('\n'));
    if (identity.loggedIn !== true || !identity.identity) throw new Error('Unable to confirm logged-in identity');
    return String(identity.identity);
  };
  if (!readOnly && (slug === 'authorize' && platform === 'upwork' || values.exec === true)) {
    if (values.exec !== true || values['allow-untested'] !== true) throw new Error('Migrated write requires --exec and --allow-untested');
    if (session && !session['expected-identity']) throw new Error('Configure the expected account identity before execution.');
    if (session && ability.primary !== 'api') {
      const result = await maintainSession(context, true);
      if (result.status !== 'authenticated') throw new Error('Account check failed: ' + result.status);
    }
  }
  const captured = await collect(() => run(platform === 'x' ? { ...values, table } : values, context));
  if (captured.code !== 0) {
    const message = [...captured.errors, ...captured.lines].join('\n') || 'Capability failed (' + captured.code + ')';
    if (captured.code === 3) throw new CliError('RESULT_UNCONFIRMED', message, 'Inspect the real platform result before retrying.');
    throw new CliError('MIGRATED_COMMAND_FAILED', message);
  }
  if (captured.errors.length) for (const warning of captured.errors) console.error(warning);
  const text = captured.lines.join('\n');
  if (!text) return [];
  try { const value = JSON.parse(text); return Array.isArray(value) ? value : [value]; }
  catch { return captured.lines.map(message => ({ message })); }
}
