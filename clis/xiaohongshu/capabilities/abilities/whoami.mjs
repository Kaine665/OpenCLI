import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 查登录态：问后端"我是谁"，不看 DOM 元素。
// 发布页/编辑器常常没有头像之类登录标志，只看 DOM 会把有效会话误判成未登录。
import * as cdp from '../lib/cdp.mjs';

const HOME = 'https://creator.xiaohongshu.com/new/home';
const API = /\/api\/galaxy\/user\/info(?:[?#]|$)/i;

function pick(obj) {
  const d = obj?.data ?? obj;
  const u = d?.user ?? d?.basic_info ?? d?.user_info ?? d;
  // 身份使用平台内部用户 ID，用户可修改的 redId 不作为身份依据。
  const name = u?.nickname || u?.nickName || u?.nick_name || u?.userName || u?.user_name || u?.name;
  const id = u?.userId || u?.user_id || u?.userid || u?.id;
  return id ? { name, id } : null;
}

export async function run(args = {}) {
  let jsons;
  try {
    jsons = await cdp.captureJson(HOME, API, 16000);
  } catch (e) {
    adapterOutput.error('未取到账号信息。可能是未登录，或接口路径已变。');
    if (e.hits?.length) adapterOutput.error('抓到的候选接口：' + e.hits.map(h => h.url).join(' , '));
    return 2;
  }
  for (const { json } of jsons) {
    if (json?.code !== undefined && json.code !== 0) continue;
    const who = pick(json);
    if (who) {
      if (args.json) { adapterOutput.log(JSON.stringify({loggedIn:true,identity:String(who.id),name:who.name})); return 0; }
      adapterOutput.log(`已登录：${who.name || '(无昵称)'}${who.id ? '  ID ' + who.id : ''}`);
      return 0;
    }
  }
  adapterOutput.error('未取到账号信息。可能是未登录，或接口字段名已变。');
  adapterOutput.error('抓到的候选接口：' + jsons.map(j => j.url).join(' , '));
  return 2;
}
