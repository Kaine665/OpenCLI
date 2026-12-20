import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 发布/回复/引用共用的提交流程：默认干跑；--exec 才上传媒体 + 发一次 + 回读。
// 提交只发一次，异常不重发；回读不到或字段不一致都只报 submitted（退出码 3）。
import * as x from './x_api.mjs';
import { tweetCreateRoute } from './text.mjs';

export async function runPostAction({ args, text, images, replyTo = null, quoteId = null, label, prefix }) {
  const route = tweetCreateRoute(text);
  adapterOutput.log(`正文（加权 ${route.weighted}，走 ${route.operation}）：`);
  adapterOutput.log(text.length > 500 ? text.slice(0, 500) + `…（共 ${text.length} 字）` : text);
  if (replyTo) adapterOutput.log(`回复目标：${replyTo}`);
  if (quoteId) adapterOutput.log(`引用目标：${quoteId}`);
  if (images.length) adapterOutput.log(`图片 ${images.length} 张：${images.map(i => i.path.split(/[\\/]/).pop()).join(', ')}`);

  if (!args.exec) {
    adapterOutput.log('\n干跑结束。加 --exec 才会真的发布（对外可见）。');
    if (route.operation === 'CreateNoteTweet') adapterOutput.log('提示：正文超过 280 加权字符，将走长文接口，需要账号有 Premium 长文权益。');
    return 0;
  }

  let tab;
  let attempted = false;
  try {
    tab = await x.openSession();
    const mediaIds = [];
    for (let i = 0; i < images.length; i++) {
      adapterOutput.log(`  上传图片 ${i + 1}/${images.length}：${images[i].path.split(/[\\/]/).pop()}`);
      mediaIds.push(await x.uploadMedia(tab, images[i]));
    }
    // 创建请求只发一次；超时/异常不自动重试。
    attempted = true;
    const created = await x.createTweet(tab, { text, replyTo, quoteId, mediaIds });
    adapterOutput.log(`\nsubmitted  已提交${label}，ID ${created.id}  https://x.com/i/status/${created.id}`);
    adapterOutput.log('  等待回读确认（只查不发）...');
    const res = await x.verifyCreatedTweet(tab, created.id, {
      text,
      mediaCount: images.length,
      replyTo,
      quoteId,
    });
    if (res.status === 'verified') {
      adapterOutput.log(`\nverified  ${label} ${created.id}  作者 @${res.tweet.author?.screen_name || '?'}  正文/图片/目标已回读一致`);
      return 0;
    }
    if (res.status === 'mismatch') {
      adapterOutput.log(`\nsubmitted  已提交，但回读不一致：${res.reason}`);
      adapterOutput.log(`  ${res.tweet.url || 'https://x.com/i/status/' + created.id}`);
      adapterOutput.log('  先别重发，手工打开链接核对。');
      return 3;
    }
    adapterOutput.log(`\nsubmitted  已提交${label}（ID ${created.id}），但暂时回读不到；先去主页核对，先别重发。`);
    return 3;
  } catch (e) {
    if (e instanceof x.LoginError) {
      adapterOutput.error(e.message);
      return 2;
    }
    adapterOutput.error('\nfailed  ' + e.message);
    adapterOutput.error('  提交结果未确认；先别重发，去主页核对。');
    if (tab) { try { adapterOutput.error('现场：' + await tab.dump(`${prefix}-fail`, e)); } catch {} }
    return attempted ? 3 : 1;
  } finally {
    if (tab) await tab.close();
  }
}
