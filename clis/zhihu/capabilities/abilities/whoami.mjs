import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 查登录态与账号底数：GET /api/v4/me。
// 不看 DOM，也不依赖头像之类标志——只看接口返回的 id 与昵称。
import * as cdp from '../lib/cdp.mjs';

const HOME = 'https://www.zhihu.com/';

export async function run(args = {}) {
  const tab = await cdp.Tab.open();
  try {
    await tab.go(HOME);
    await cdp.waitFor(tab, `document.readyState === 'complete'`, 15000, '知乎首页加载');

    const me = await cdp.fetchJson(tab, '/api/v4/me');
    if (me.status === 401 || me.status === 403) {
      adapterOutput.error(`未登录（HTTP ${me.status}）。先在 Publish profile 里手动登录知乎。`);
      return 2;
    }
    if (me.status !== 200 || !me.json?.id) {
      adapterOutput.error(`取账号信息失败（HTTP ${me.status}）：${(me.text || '').slice(0, 200)}`);
      return 2;
    }

    const u = me.json;
    if (args.json) {
      adapterOutput.log(JSON.stringify({loggedIn:true,identity:String(u.id),urlToken:u.url_token,name:u.name}));
      return 0;
    }
    // 底数另取一次：/me 不带计数，members/{token} 才有
    const prof = await cdp.fetchJson(tab, `/api/v4/members/${u.url_token}?include=answer_count,articles_count,follower_count,voteup_count`);
    const p = prof.status === 200 ? prof.json : {};

    adapterOutput.log(`已登录：${u.name}  主页令牌 ${u.url_token}`);
    adapterOutput.log(`  ID ${u.id}`);
    const nums = [['回答', 'answer_count'], ['文章', 'articles_count'], ['关注者', 'follower_count'], ['获赞', 'voteup_count']]
      .map(([label, k]) => `${label} ${p[k] ?? 'null'}`).join('  ');
    adapterOutput.log(`  ${nums}`);
    return 0;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('whoami-fail', e)); } catch {}
    return 1;
  } finally {
    await tab.close();
  }
}
