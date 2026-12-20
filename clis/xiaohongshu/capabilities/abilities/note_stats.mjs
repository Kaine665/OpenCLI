import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 笔记累计表现：阅读/点赞/收藏/评论/分享，并原样落盘快照。
// 平台缺的指标（曝光）写 null，不写 0；0 只代表平台明确给了 0。
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { dataPath } from '../../../_shared/capabilities/data-paths.mjs';
import * as cdp from '../lib/cdp.mjs';

const MANAGER = 'https://creator.xiaohongshu.com/new/note-manager';
const API = /\/note\/user\/posted/;
const OUT_DIR = dataPath('reports', 'xhs');

const FIELDS = [
  ['view_count', '阅读'],
  ['likes', '点赞'],
  ['collected_count', '收藏'],
  ['comments_count', '评论'],
  ['shared_count', '分享'],
];

export async function run(args) {
  let jsons;
  try {
    jsons = await cdp.captureJson(MANAGER, API, 8000);
  } catch (e) {
    adapterOutput.error('没抓到笔记列表接口。可能未登录，或页面没加载完。');
    if (e.hits?.length) adapterOutput.error('抓到的候选接口：' + e.hits.map(h => h.url).join(' , '));
    return 2;
  }

  const json = jsons[0].json;
  if ((json?.code !== undefined && json.code !== 0) || !Array.isArray(json?.data?.notes)) { adapterOutput.error('笔记数据响应失败或结构异常，无法确认统计结果。'); return 1; }
  let notes = json.data.notes;
  if (args.note) {
    notes = notes.filter(n => n.id === args.note);
    if (!notes.length) {
      adapterOutput.error(`账号下没有笔记 ${args.note}`);
      return 1;
    }
  }
  if (!notes.length) {
    adapterOutput.log('账号下暂无笔记');
    return 0;
  }

  mkdirSync(OUT_DIR, { recursive: true });
  const local = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 19).replace(/[:T]/g, '');
  const file = join(OUT_DIR, `notes-posted-${local}-${randomUUID()}.json`);
  writeFileSync(file, JSON.stringify({
    fetched_at: new Date().toISOString(),
    api: jsons[0].url,
    raw: json,
  }, null, 2), 'utf8');

  adapterOutput.log(`采集时间 ${new Date().toLocaleString('zh-CN', { hour12: false })}（后台不提供数据截止时间，按采集时刻记）`);
  for (const n of notes) {
    const t = new Date(n.time).toLocaleString('zh-CN', { hour12: false });
    const nums = FIELDS.map(([k, label]) => `${label} ${n[k] ?? 'null'}`).join('  ');
    adapterOutput.log(`\n${(n.display_title || '(无标题)').slice(0, 36)}`);
    adapterOutput.log(`  ${n.id}  发布 ${t}`);
    adapterOutput.log(`  ${nums}  曝光 null（账号未开通数据权限）`);
  }
  adapterOutput.log(`\n快照：${file}`);
  return 0;
}
