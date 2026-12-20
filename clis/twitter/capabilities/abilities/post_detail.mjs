import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 推文详情：按推文 ID 或链接读单条公开推文，不限本人；返回正文、作者、时间、媒体、互动数据与回复串。
import * as x from '../lib/x_api.mjs';
import { parseTweetId } from '../lib/text.mjs';
import { num, oneLine } from '../lib/format.mjs';

export async function run(args) {
  const id = parseTweetId(args.id);
  if (!id) {
    adapterOutput.error('用法：x detail --id <推文ID|链接>');
    return 1;
  }
  let tab;
  try {
    tab = await x.openSession();
    const { focal, replies } = await x.getTweetDetail(tab, id);
    if (!focal) { adapterOutput.error(`读不到推文 ${id}（可能已删除、受保护或登录态失效）`); return 1; }
    adapterOutput.log(`推文 ${focal.id}  ${focal.url}`);
    adapterOutput.log(`  作者：${focal.author?.name || '(无名)'}  @${focal.author?.screen_name || '?'}  (${focal.author?.id || '?'})`);
    adapterOutput.log(`  时间：${focal.created_at || 'null'}  语言：${focal.lang || 'null'}${focal.is_note_tweet ? '  长文 NoteTweet' : ''}`);
    if (focal.reply_to_id) adapterOutput.log(`  回复 @${focal.reply_to_screen_name || '?'} 的推文 ${focal.reply_to_id}`);
    if (focal.quoted) adapterOutput.log(`  引用推文：${focal.quoted.id}  ${focal.quoted.author || ''}  ${oneLine(focal.quoted.text, 200)}`);
    const m = focal.metrics || {};
    adapterOutput.log(`  数据：浏览 ${num(m.views)}  点赞 ${num(m.likes)}  转推 ${num(m.retweets)}  回复 ${num(m.replies)}  引用 ${num(m.quotes)}  书签 ${num(m.bookmarks)}`);
    if (focal.media?.length) {
      adapterOutput.log(`  媒体 ${focal.media.length} 个：`);
      for (const md of focal.media) adapterOutput.log(`    - ${md.type} ${md.url || md.video_url || '?'}${md.alt_text ? `  alt: ${md.alt_text}` : ''}`);
    }
    adapterOutput.log('  正文：');
    adapterOutput.log(focal.text);
    if (replies.length) {
      adapterOutput.log(`\n回复串（共取到 ${replies.length} 条，列前 5 条）：`);
      for (const r of replies.slice(0, 5)) {
        const rm = r.metrics || {};
        adapterOutput.log(`  ${r.id}  @${r.author?.screen_name || '?'}  ${r.created_at || '?'}  赞 ${num(rm.likes)}  评 ${num(rm.replies)}`);
        adapterOutput.log(`    ${oneLine(r.text, 160)}`);
      }
    }
    return 0;
  } catch (e) {
    if (e instanceof x.LoginError) { adapterOutput.error(e.message); return 2; }
    adapterOutput.error('\nfailed  ' + e.message);
    if (tab) { try { adapterOutput.error('现场：' + await tab.dump('post-detail-fail', e)); } catch {} }
    return 1;
  } finally {
    if (tab) await tab.close();
  }
}