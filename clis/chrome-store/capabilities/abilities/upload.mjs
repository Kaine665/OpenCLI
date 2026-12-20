import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 上传新包：上传 ≠ 发布，传完还要 chrome publish。默认 dry-run。
import { existsSync, statSync } from 'node:fs';
import { uploadPackage, fetchStatus } from '../lib/api.mjs';
import { resolve } from '../lib/registry.mjs';
import { confirmedItem, assertExpectedPublisher } from '../lib/write-state.mjs';
import { observeWriteResult } from '../../../_shared/capabilities/write-result.mjs';

export async function run(args, context) {
  let attempted = false;
  try {
    const item = resolve(args.item);
    if (!args.zip) { adapterOutput.error('需要 --zip <本地 zip 绝对路径>'); return 1; }
    if (!existsSync(args.zip)) { adapterOutput.error(`找不到文件：${args.zip}`); return 1; }
    const info = statSync(args.zip);
    if (!info.isFile() || !/\.zip$/i.test(args.zip) || info.size === 0) { adapterOutput.error('需要非空 ZIP 文件'); return 1; }
    const size = info.size;

    if (!args.exec) {
      adapterOutput.log(JSON.stringify({ dryRun: true, action: 'uploadPackage', id: item.id, zip: args.zip, sizeMB: +(size / 1048576).toFixed(2) }, null, 1));
      return 0;
    }

    assertExpectedPublisher(context);
    const before = confirmedItem(await fetchStatus(item.id), item.id);
    if (!before || before.lastAsyncUploadState === 'IN_PROGRESS') throw new Error('条目状态未确认或已有上传进行中。');
    attempted = true;
    const r = await uploadPackage(item.id, args.zip);
    const outcome = await observeWriteResult(async () => confirmedItem(await fetchStatus(item.id), item.id), after => {
      if (after.lastAsyncUploadState !== 'SUCCEEDED') return false;
      return r?.uploadState === 'IN_PROGRESS' || before.lastAsyncUploadState !== 'SUCCEEDED' ||
        [after.submittedItemRevisionStatus, after.publishedItemRevisionStatus].some(revision => r?.crxVersion && revision?.distributionChannels?.some(channel => channel.crxVersion === r.crxVersion));
    }, { attempts: r?.uploadState === 'IN_PROGRESS' ? 20 : 1, wait: () => new Promise(resolve => setTimeout(resolve, 3000)) });
    const state = outcome.observed?.lastAsyncUploadState || null;
    adapterOutput.log(JSON.stringify({
      action: 'uploadPackage', id: item.id, state, crxVersion: r?.crxVersion || null,
      verified: outcome.code === 0,
      note: outcome.code === 0 ? '包已上传，尚未发布；要上线还得跑 chrome publish。' : '结果未确认，先跑 chrome status 看 lastUpload。',
    }, null, 1));
    return outcome.code;
  } catch (e) {
    adapterOutput.error(e.message + (e.hint ? `\n${e.hint}` : ''));
    return attempted ? 3 : 1;
  }
}
