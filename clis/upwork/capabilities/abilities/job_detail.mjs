import { checkedJob, printJson, readFreelancer, stringArg } from '../lib/read.mjs';

export async function run(args, context) {
  const id = stringArg(args.id, '--id');
  if (!/^\d+$|^~02[\da-z]+$|^https:\/\/(?:www\.)?upwork\.com\//i.test(id)) throw new Error('--id 需要数字职位 ID、~02 开头的职位标识或 Upwork 职位链接。');
  const data = checkedJob(await readFreelancer(args, call => call('find_jobs', 'get', { id })), id);
  if (context.ability.slug === 'client_detail') {
    if (!data.client_record || typeof data.client_record !== 'object') throw new Error('该职位未返回可核实的客户记录。');
    return printJson({ job_id: data.data.marketplaceJobPosting.id, client: data.client_record, open_jobs: data.client_open_jobs ?? null, work_history: data.client_work_history ?? null, feedback: data.client_feedback ?? null, trace_id: data.trace_id });
  }
  if (context.ability.slug === 'proposal_requirements') {
    return printJson({ job_id: data.data.marketplaceJobPosting.id, title: data.data.marketplaceJobPosting.content.title, can_apply:data.can_apply ?? null, applied:data.applied ?? null, connects_cost:data.connects_cost ?? null, connects_balance:data.connects_balance ?? null, preferred_qualifications:data.preferred_qualifications ?? null, workflow_state:data.data.marketplaceJobPosting.workFlowState ?? null, bid_stats_available:data.bid_stats_available ?? null, bid_stats_note:data.bid_stats_note ?? null });
  }
  return printJson(data);
}
