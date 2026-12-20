import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parse } from 'yaml';
import { executeAbility } from '../clis/_shared/capabilities/execute.mjs';
import { expectedIdentity } from '../clis/_shared/capabilities/identity.mjs';

const sites = ['chrome-store','codex','doubao','hackernews','upwork','twitter','xiaohongshu','zhihu'];
const root = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('cli-manifest.json', root), 'utf8'));
const entries = new Set(manifest.map(entry => entry.site + ' ' + entry.name));
let registered = 0, migrated = 0;
for (const site of sites) {
  const directory = new URL('clis/' + site + '/capabilities/', root);
  const doc = parse(readFileSync(new URL('abilities.yaml', directory), 'utf8'));
  const registry = parse(readFileSync(new URL('implementations.yaml', directory), 'utf8'));
  for (const category of doc.categories) {
    for (const ability of category.abilities) {
      registered++;
      if (!ability.using) continue;
      migrated++;
      assert.ok(entries.has(ability['opencli-command']), 'Missing native command: ' + ability.slug);
      const implementation = registry.implementations[ability.implementation];
      assert.ok(implementation?.file && existsSync(new URL(implementation.file, directory)), 'Missing implementation: ' + ability.slug);
      for (const { ref } of implementation.sources) assert.ok(registry.sources[ref], 'Missing source: ' + ref);
    }
  }
}
console.log(JSON.stringify({ registered, migrated, result: 'manifest and implementation links pass' }));
let enteredWrite = false;
await assert.rejects(executeAbility({
  run: async () => { enteredWrite = true; return 0; },
  args: { exec: true },
  directory: new URL('clis/twitter/capabilities/', root),
  platform: 'x',
  slug: 'delete_post',
}), /requires --exec and --allow-untested/);
assert.equal(enteredWrite, false, 'Unverified write reached the implementation');
console.log(JSON.stringify({ result:'unverified write blocked before entering implementation' }));
if (!process.argv.includes('--live')) process.exit(0);

function call(site, command, ...args) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('dist/src/main.js', root)), site, command, ...args, '-f', 'json'], {
    encoding: 'utf8', timeout: 120000, maxBuffer: 16 * 1024 * 1024, windowsHide: true,
  });
  const envelope = JSON.parse(result.stdout);
  assert.equal(result.status, 0, site + ' ' + command + ' failed: ' + (envelope.error?.code ?? 'unknown'));
  assert.equal(envelope.ok, true);
  return envelope.data;
}

async function publicData(path) {
  const response = await fetch('https://hacker-news.firebaseio.com/v0/' + path + '.json', { signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200);
  return response.json();
}
const actual = call('hackernews', 'post-detail', '--id', '8863')[0];
const reference = await publicData('item/8863');
for (const field of ['id','type','by','title','time']) assert.equal(actual[field], reference[field]);
const comments = call('hackernews','list-comments','--id','8863','--limit','2');
assert.deepEqual(comments.map(comment => comment.id), reference.kids.slice(0, 2));
assert.ok(comments.every(comment => comment.parent === 8863));
const user = call('hackernews','user-lookup','dhouston')[0];
const expectedUser = await publicData('user/dhouston');
assert.equal(user.id, expectedUser.id);
assert.equal(user.created, expectedUser.created);
const before = await publicData('topstories');
const list = call('hackernews','list-posts','--type','top','--limit','2');
const after = await publicData('topstories');
assert.equal(list.length, 2);
assert.ok([before,after].some(feed => list.every((item,index) => item.id === feed[index])));
console.log(JSON.stringify({ site:'hackernews', capabilities:4, result:'IDs, reference fields, comment parent and feed ordering match' }));
const browserPlatforms = { 'chrome-store':'chrome', twitter:'x', xiaohongshu:'xhs', zhihu:'zhihu' };
for (const [site, platform] of Object.entries(browserPlatforms)) {
  const expected = expectedIdentity(platform);
  if (!expected) { console.log(JSON.stringify({ site, result:'skipped: configure expected account identity' })); continue; }
  const account = call(site,site === 'chrome-store' ? 'whoami' : 'upa-whoami')[0];
  assert.equal(account.loggedIn, true);
  assert.equal(String(account.identity), String(expected));
  console.log(JSON.stringify({site, result:'actual identity matches configured account'}));
}
for (const [site, version] of [['codex','0.169.0'],['doubao','2.37.2']]) {
  assert.equal(call(site,'cli-version')[0].version, version);
  console.log(JSON.stringify({site, result:'installed CLI version matches registered source', version}));
}
assert.equal(call('codex','run-task','--prompt','migration dry run')[0].status,'dry-run');
assert.equal(call('chrome-store','publish','--item','abcdefghijklmnopabcdefghijklmnop')[0].dryRun,true);
assert.match(call('twitter','delete-post','--id','1234567890123456789').map(row=>row.message).join(' '),/干跑/);
console.log(JSON.stringify({ result:'three dry-run paths pass; no write or model invocation' }));
const jobs = call('upwork','search-jobs','--query','AI automation','--limit','2')[0].jobs;
assert.ok(jobs.length > 0 && jobs.length <= 2);
assert.equal(new Set(jobs.map(job=>job.id)).size,jobs.length);
const detail = call('upwork','job-detail','--id',String(jobs[0].id))[0].data.marketplaceJobPosting;
assert.equal(String(detail.id),String(jobs[0].id));
assert.equal(detail.content.title,jobs[0].title);
console.log(JSON.stringify({site:'upwork',result:'search job ID and title match live detail'}));
