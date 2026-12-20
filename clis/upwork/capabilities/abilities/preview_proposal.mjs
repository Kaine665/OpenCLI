import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { validateDraft } from './draft_proposal.mjs';
import { checkedJob, printJson, readFreelancer, stringArg } from '../lib/read.mjs';

export async function checkDuplicate(call, jobId) {
  const invitations = await call('list_freelancer_proposals','invitations',{job_posting_id:jobId,status:'pending',limit:1});
  if (!Array.isArray(invitations.data?.invitations)) throw new Error('无法核实目标职位是否已有邀请。');
  if (invitations.data.invitations.length || invitations.hasMore || invitations.totalCount>0) throw new Error('目标职位已有邀请，请核对邀请并使用相应回复流程。');
  for(const status of ['Pending','Accepted','Offered','Activated','Declined','Hired','Withdrawn','Archived']) {
    let cursor;
    const seen = new Set();
    do {
      const params={status,limit:25,...(cursor?{cursor}:{})};
      const result=await call('list_freelancer_proposals','list',params);
      const page=result.data?.vendorProposals;
      if(!Array.isArray(page?.edges)) throw new Error(`无法核实 ${status} 投递记录。`);
      for(const edge of page.edges) {
        const posting=edge.node?.marketplaceJobPosting;
        if(!posting?.id) throw new Error('已有投递记录缺少职位 ID，无法确认是否重复。');
        if(String(posting.id)===jobId) throw new Error(`该职位已有投递（${status}），请先查看已有申请。`);
      }
      const more=page.pageInfo?.hasNextPage??result.hasMore;
      if(more===true) {
        cursor=page.pageInfo?.endCursor;
        if(!cursor||seen.has(cursor)) throw new Error(`无法继续核实 ${status} 投递的分页。`);
        seen.add(cursor);
      } else if(more===false) cursor=undefined;
      else throw new Error(`无法确认 ${status} 投递是否已查完。`);
    } while(cursor);
  }
}

export async function createOfficialPreview(call,draft) {
    const job=checkedJob(await call('find_jobs','get',{id:draft.job_reference}),draft.job_reference);
    if(job.can_apply!==true||job.applied!==false) throw new Error('未确认职位仍可投递且无已有申请，请先核对实际状态。');
    if(typeof job.connects_cost!=='number'||typeof job.connects_balance!=='number'||job.connects_balance<job.connects_cost+(draft.boost_connects||0)) throw new Error('无法确认 Connects 余额足够。');
    await checkDuplicate(call,draft.job_reference);
    const highlights=await call('get_profile','list_highlights',{work_history_state:'completed',work_history_page:1});
    for(const [field,section] of Object.entries({portfolio_project_ids:'portfolio_projects',work_history_ids:'work_history',certificate_ids:'certificates'})) {
      const ids=draft[field]||[];
      if(!ids.length) continue;
      const available=highlights[section];
      if(!Array.isArray(available)||ids.some(id=>!available.some(x=>String(x.id)===id))) throw new Error(`无法核对用户选择的 ${field}。`);
    }
    const preview=await call('manage_proposals','create',draft,{preview:true});
    const previewId=preview.preview_id;
    if(typeof previewId!=='string'||!previewId) throw new Error('官方未返回可确认的投递预览 ID，请通过返回提示补齐要求后继续。');
    let readback;
    try { readback=await call('get_preview','get',{type:'proposal',id:previewId},{preview:true}); }
    catch (error) { throw new Error(`已取得官方预览 ${previewId}，回读失败，请核对原预览后再处理。${error.message}`, {cause:error}); }
    const stored=readback.params??readback.preview?.params??readback.data?.params;
    if(!stored||String(stored.job_reference)!==draft.job_reference) throw new Error(`已取得官方预览 ${previewId}，但回读尚无法确认目标职位。请核对该预览，避免重复创建。`);
    for(const [key,expected] of Object.entries(draft)) {
      const actual=key==='charged_amount'?Number(stored[key]):stored[key]??(Array.isArray(expected)&&expected.length===0?[]:undefined);
      if(!isDeepStrictEqual(actual,expected)) throw new Error(`官方预览 ${previewId} 的 ${key} 与输入不一致，请核对该预览。`);
    }
    return {mode:'official-preview',preview_id:previewId,requires_user_confirmation:true,submitted:false,job_id:draft.job_reference,preview,readback};
}

export async function run(args) {
  if(args.exec!==true) throw new Error('官方预览会生成服务端待确认记录。先用 upwork draft 审阅，再以 --exec 显式创建预览。');
  const draft=validateDraft(JSON.parse(readFileSync(stringArg(args.file,'--file'),'utf8').replace(/^\uFEFF/,'')));
  const result=await readFreelancer(args,call=>createOfficialPreview(call,draft));
  return printJson(result);
}
