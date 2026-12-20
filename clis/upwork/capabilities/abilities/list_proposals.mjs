import { integerArg, printJson, readFreelancer, stringArg } from '../lib/read.mjs';

const statuses = ['Accepted','Declined','Withdrawn','Offered','Activated','Archived','Hired','Pending'];

export async function run(args) {
  const statusInput = stringArg(args.status ?? 'Accepted', '--status');
  const status = statuses.find(s => s.toLowerCase() === statusInput.toLowerCase());
  if (!status) throw new Error(`--status 支持 ${statuses.join(', ')}；Accepted 表示已提交。`);
  const params = { status, limit:integerArg(args.limit ?? 10, '--limit', 1, 25), sort_field:'MODIFIEDDATETIME', sort_order:'DESC' };
  if (args.cursor !== undefined) params.cursor = stringArg(args.cursor, '--cursor');
  const result = await readFreelancer(args, call => call('list_freelancer_proposals', 'list', params));
  const page = result.data?.vendorProposals;
  if (!Array.isArray(page?.edges) || page.edges.length > params.limit || page.edges.some(edge => !edge.node?.id || !edge.node.status)) throw new Error('投递列表缺少可核实的结构或状态。');
  return printJson({ ...result, requested_status:status, status_note:'Accepted 表示已提交并通过校验；Offered / Hired 等才表示后续进展。' });
}
