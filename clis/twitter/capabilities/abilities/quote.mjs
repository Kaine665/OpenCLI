import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 引用推文：CreateTweet 的 variables.attachment_url 指向被引用推文；不是纯转推。
import { requireText, requireImages } from '../lib/input.mjs';
import { findLeak, parseTweetId } from '../lib/text.mjs';
import { runPostAction } from '../lib/post_action.mjs';

export async function run(args) {
  const quoteId = parseTweetId(args.id);
  if (!quoteId) {
    adapterOutput.error('用法：x quote --id <推文ID|链接> [--text <正文> | --file <稿.md>] [--images <a.jpg,b.png>] [--exec]');
    adapterOutput.error('必须给明确的推文 ID 或 status 链接。');
    return 1;
  }
  let text, images;
  try {
    text = requireText(args);
    images = requireImages(args);
  } catch (e) {
    adapterOutput.error(e.message);
    return 1;
  }
  const leak = findLeak(text);
  if (leak) {
    adapterOutput.error(`稿件含不该公开的内容（${leak.label}）：${leak.sample}`);
    return 1;
  }
  return runPostAction({ args, text, images, quoteId, label: '引用推文', prefix: 'quote' });
}