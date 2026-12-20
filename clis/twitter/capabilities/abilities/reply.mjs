import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 回复推文：CreateTweet 的 variables.reply 指向被回复推文。
import { requireText, requireImages } from '../lib/input.mjs';
import { findLeak, parseTweetId } from '../lib/text.mjs';
import { runPostAction } from '../lib/post_action.mjs';

export async function run(args) {
  const replyTo = parseTweetId(args.to);
  if (!replyTo) {
    adapterOutput.error('用法：x reply --to <推文ID|链接> [--text <正文> | --file <稿.md>] [--images <a.jpg,b.png>] [--exec]');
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
  return runPostAction({ args, text, images, replyTo, label: '回复', prefix: 'reply' });
}