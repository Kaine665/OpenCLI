import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
import { withMcp } from './mcp.mjs';

export async function callTool(client, name, args, { preview = false } = {}) {
  const result = await client.callTool({ name: `upwork__${name}`, arguments: args });
  if (result.isError) throw new Error(`Upwork 工具 ${name} 调用失败：${result.content?.find(part => part.type === 'text')?.text || '无错误详情'}`);
  const content = result.structuredContent ?? JSON.parse(result.content?.find(part => part.type === 'text')?.text || 'null');
  if (!content || typeof content !== 'object' || content.error_code || content.error || ['error','failed'].includes(content.status) || (content.status && content.status !== 'ok' && !(preview && content.preview_id))) {
    throw new Error(`Upwork 工具 ${name} 未成功：${JSON.stringify(content)}`);
  }
  return content;
}

export async function selectFreelancer(client, name) {
  const response = await callTool(client, 'list_accounts', {});
  if (!Array.isArray(response.accounts)) throw new Error('无法确认 Upwork 可用账号。');
  const freelancers = response.accounts.filter(account => account.role_label === 'Freelancer' && (!name || account.name === name));
  if (freelancers.length !== 1 || !freelancers[0].org_uid) throw new Error('无法唯一确认自由职业者账号，请使用 --account <账号名称>。');
  return freelancers[0];
}

export async function readFreelancer(args, action, options = {}) {
  const accountName = args.account || process.env.UPWORK_ACCOUNT;
  if (accountName && typeof accountName !== 'string') throw new Error('--account 需要账号名称。');
  return withMcp(async (client, refreshEvidence) => {
    const account = await selectFreelancer(client, accountName);
    const call = (tool, action, params = {}, options = {}) => callTool(client, tool, { org_uid: account.org_uid, action, params }, options);
    return action(call, { name:account.name, role:account.role_label }, refreshEvidence);
  }, options);
}

export function printJson(value) {
  adapterOutput.log(JSON.stringify(value, (key, item) => key === 'org_uid' || key === 'orgUid' ? undefined : item, 2));
  return 0;
}

export function stringArg(value, name) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${name} 不能为空。`);
  return value.trim();
}

export function integerArg(value, name, min, max) {
  if (typeof value === 'boolean' || (typeof value === 'string' && !value.trim()) || !Number.isSafeInteger(Number(value)) || Number(value) < min || Number(value) > max) throw new Error(`${name} 必须是 ${min}–${max} 的整数。`);
  return Number(value);
}

export function checkedJob(response, id) {
  const job = response.data?.marketplaceJobPosting;
  if (!job?.id || !job.content?.title || !job.url) throw new Error('Upwork 未返回可核实的职位详情。');
  const expected = String(id);
  if (/^\d+$/.test(expected)) {
    if (String(job.id) !== expected) throw new Error('职位详情 ID 和输入不一致。');
  } else {
    const requested = /^~02[\da-z]+$/i.test(expected) ? expected : jobLinkToken(expected);
    const actual = jobLinkToken(job.url);
    if (!requested || !actual || requested !== actual) throw new Error('职位详情链接和输入不一致。');
  }
  return response;
}

function jobLinkToken(href) {
  try {
    const url = new URL(href);
    if (url.protocol !== 'https:' || !['upwork.com','www.upwork.com'].includes(url.hostname)) return null;
    return url.pathname.match(/(?:^|[\/_-])(~02[\da-z]+)(?:\/|$)/i)?.[1] ?? null;
  } catch { return null; }
}
