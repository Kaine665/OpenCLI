import { printJson, readFreelancer, stringArg } from '../lib/read.mjs';

export async function run(args) {
  const id = stringArg(args.id, '--id');
  const response = await readFreelancer(args, call => call('list_freelancer_proposals', 'get', { id }));
  const proposal = response.data?.vendorProposal;
  if (String(proposal?.id) !== id || !proposal.status) throw new Error('投递详情 ID 或状态无法确认。');
  return printJson(response);
}
