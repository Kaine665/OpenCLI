import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 用户资料：按 @handle 或 user_id 查公开资料（昵称、简介、粉丝数、关注数、推文数）。
import * as x from '../lib/x_api.mjs';
import { parseUserInput } from '../lib/text.mjs';
import { profileLines } from '../lib/format.mjs';

export async function run(args) {
  const input = args._[0] || (typeof args.id === 'string' ? args.id : '') || (typeof args.handle === 'string' ? args.handle : '');
  const parsed = parseUserInput(input);
  if (!parsed) {
    adapterOutput.error('用法：x user <@handle|user_id>');
    return 1;
  }
  let tab;
  try {
    tab = await x.openSession();
    const u = parsed.kind === 'id'
      ? await x.getUserByRestId(tab, parsed.value)
      : await x.getUserByScreenName(tab, parsed.value);
    if (!u) { adapterOutput.error(`读不到用户 ${input}（不存在、被冻结或不可见）`); return 1; }
    for (const line of profileLines(u)) adapterOutput.log(line);
    return 0;
  } catch (e) {
    if (e instanceof x.LoginError) { adapterOutput.error(e.message); return 2; }
    adapterOutput.error('\nfailed  ' + e.message);
    if (tab) { try { adapterOutput.error('现场：' + await tab.dump('user-lookup-fail', e)); } catch {} }
    return 1;
  } finally {
    if (tab) await tab.close();
  }
}