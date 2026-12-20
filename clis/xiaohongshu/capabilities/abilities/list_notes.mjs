import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 笔记列表：只读 id / 标题 / 发布时间 / 在架状态，不取计数。
// 数据来自创作中心笔记管理页自己发出的请求，不自己拼接口（接口要签名头，直接调会 code:-1）。
import * as cdp from '../lib/cdp.mjs';

const MANAGER = 'https://creator.xiaohongshu.com/new/note-manager';
const API = /\/note\/user\/posted/;

export async function run() {
  let jsons;
  try {
    jsons = await cdp.captureJson(MANAGER, API, 8000);
  } catch (e) {
    adapterOutput.error('没抓到笔记列表接口。可能未登录，或页面没加载完。');
    if (e.hits?.length) adapterOutput.error('抓到的候选接口：' + e.hits.map(h => h.url).join(' , '));
    return 2;
  }
  const json = jsons[0].json;
  if ((json?.code !== undefined && json.code !== 0) || !Array.isArray(json?.data?.notes)) {
    adapterOutput.error('笔记列表响应失败或结构异常，无法确认列表数据。');
    return 1;
  }
  const notes = json.data.notes;
  if (!notes.length) {
    adapterOutput.log('账号下暂无笔记');
    return 0;
  }
  adapterOutput.log(`共 ${notes.length} 条笔记：`);
  for (const n of notes) {
    const t = new Date(n.time).toLocaleString('zh-CN', { hour12: false });
    adapterOutput.log(`  ${n.id}  ${t}  ${(n.display_title || '(无标题)').slice(0, 30)}`);
  }
  return 0;
}
