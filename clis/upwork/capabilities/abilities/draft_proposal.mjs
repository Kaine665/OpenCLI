import { readFileSync } from 'node:fs';
import { checkedJob, printJson, readFreelancer, stringArg } from '../lib/read.mjs';

export function validateDraft(draft) {
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) throw new Error('投递草稿必须为 JSON 对象。');
  const allowed = ['job_reference','cover_letter','charged_amount','attachments','answers','payment_mode','estimated_duration','milestones','portfolio_project_ids','work_history_ids','certificate_ids','boost_connects'];
  for (const key of Object.keys(draft)) if (!allowed.includes(key)) throw new Error(`投递草稿中不支持的字段：${key}`);
  if (typeof draft.job_reference !== 'string' || !/^\d+$/.test(draft.job_reference)) throw new Error('job_reference 必须是实际搜索结果的数字字符串 ID。');
  const cover = stringArg(draft.cover_letter,'cover_letter');
  if ([...cover].length > 5000) throw new Error('申请信最多 5000 字符。');
  if (typeof draft.charged_amount !== 'number' || !Number.isFinite(draft.charged_amount) || draft.charged_amount <= 0) throw new Error('charged_amount 必须是实际正数报价。');
  if (!Array.isArray(draft.attachments) || draft.attachments.some(x=>typeof x!=='string'||!x.trim())) throw new Error('必须明确选择是否添加附件。attachments 使用已授权上传的文件 ID 数组，无附件填 []。');
  if (draft.answers !== undefined && (!Array.isArray(draft.answers) || draft.answers.some(x=>typeof x?.question!=='string'||!x.question.trim()||typeof x.answer!=='string'||!x.answer.trim()))) throw new Error('answers 必须为非空问题及回答的对象数组。');
  const highlightKeys=['portfolio_project_ids','work_history_ids','certificate_ids'];
  let count=0;
  for (const key of highlightKeys) {
    const ids=draft[key];
    if (ids===undefined) continue;
    if (!Array.isArray(ids) || ids.some(x=>typeof x!=='string'||!x.trim()) || new Set(ids).size!==ids.length) throw new Error(`${key} 需要唯一字符串 ID 数组。`);
    count+=ids.length;
  }
  if (count>4) throw new Error('最多选择四项作品、证书及工作历史亮点。');
  if (draft.boost_connects!==undefined && (!Number.isSafeInteger(draft.boost_connects)||draft.boost_connects<1)) throw new Error('boost_connects 必须是用户明确选择的正整数。');
  if (draft.payment_mode!==undefined && !['by_milestone','by_project'].includes(draft.payment_mode)) throw new Error('payment_mode 必须为 by_milestone 或 by_project。');
  if (draft.estimated_duration!==undefined && !['less_than_1_month','1_to_3_months','3_to_6_months','more_than_6_months'].includes(draft.estimated_duration)) throw new Error('estimated_duration 无效。');
  if (draft.payment_mode==='by_milestone') {
    if (!Array.isArray(draft.milestones)||!draft.milestones.length||draft.milestones.some(m=>typeof m?.description!=='string'||!m.description.trim()||m.description.length>200||typeof m.amount!=='number'||!Number.isFinite(m.amount)||m.amount<5||m.amount>50000)) throw new Error('里程碑需要明确描述及 5–50000 的金额。');
    const sum=draft.milestones.reduce((total,m)=>total+Math.round(m.amount*100),0);
    if(sum!==Math.round(draft.charged_amount*100)) throw new Error('里程碑金额合计必须等于报价。');
  } else if(draft.milestones!==undefined) throw new Error('milestones 仅用于 by_milestone。');
  return {...draft,cover_letter:cover};
}

export async function run(args) {
  if (args.exec) throw new Error('当前 draft 能力仅准备本地投递审阅，实际平台预览及提交需要独立验收。');
  const draft=validateDraft(JSON.parse(readFileSync(stringArg(args.file,'--file'),'utf8').replace(/^\uFEFF/,'')));
  const result=checkedJob(await readFreelancer(args,call=>call('find_jobs','get',{id:draft.job_reference})),draft.job_reference);
  const job=result.data.marketplaceJobPosting;
  const cost=result.connects_cost;
  const balance=result.connects_balance;
  const enough=typeof cost==='number'&&typeof balance==='number'&&balance>=cost+(draft.boost_connects||0);
  const preflightChecksPassed=result.can_apply===true&&result.applied===false&&enough;
  return printJson({mode:'local-preview',preflightChecksPassed,job:{id:job.id,title:job.content.title,url:job.url},checks:{can_apply:result.can_apply??null,applied:result.applied??null,connects_cost:cost??null,connects_balance:balance??null,enough_connects:enough},draft,requires:['官方重复投递及邀请检查','官方服务端预览','用户确认及提交后真实状态回读']});
}
