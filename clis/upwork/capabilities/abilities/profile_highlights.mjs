import { integerArg, printJson, readFreelancer, stringArg } from '../lib/read.mjs';

export async function run(args) {
  const state = stringArg(args.state ?? 'completed','--state');
  if (!['completed','in_progress'].includes(state)) throw new Error('--state 支持 completed 或 in_progress。');
  const page = integerArg(args.page ?? 1,'--page',1,100);
  const result = await readFreelancer(args, call => call('get_profile','list_highlights',{work_history_state:state,work_history_page:page}));
  if (!Array.isArray(result.work_history) || !Array.isArray(result.portfolio_projects) || !Array.isArray(result.certificates)) throw new Error('个人资料亮点缺少实际数据结构。');
  return printJson(result);
}
