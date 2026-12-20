import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 发布推文：纯文本 + 最多 4 张图；超 280 加权字符走 CreateNoteTweet。
// 默认干跑，--exec 才上传媒体并提交一次；回读新推文正文/图片一致才算 verified。
import { requireText, requireImages } from '../lib/input.mjs';
import { findLeak } from '../lib/text.mjs';
import { runPostAction } from '../lib/post_action.mjs';

export async function run(args) {
  let text, images;
  try {
    text = requireText(args);
    images = requireImages(args);
  } catch (e) {
    adapterOutput.error(e.message);
    adapterOutput.error('用法：x publish [--text <正文> | --file <稿.md>] [--images <a.jpg,b.png>] [--exec]');
    return 1;
  }
  const leak = findLeak(text);
  if (leak) {
    adapterOutput.error(`稿件含不该公开的内容（${leak.label}）：${leak.sample}`);
    return 1;
  }
  return runPostAction({ args, text, images, label: '推文', prefix: 'publish' });
}