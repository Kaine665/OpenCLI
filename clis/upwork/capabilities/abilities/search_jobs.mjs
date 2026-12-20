import { integerArg, printJson, readFreelancer, stringArg } from '../lib/read.mjs';

export function searchParams(args) {
  const params = { limit: integerArg(args.limit ?? 5, '--limit', 1, 10) };
  for (const [flag, field] of Object.entries({ query:'query', title:'title', category:'category', subcategory:'subcategory', cursor:'cursor', sort:'sort', 'job-type':'job_type', 'experience-level':'experience_level', location:'location' })) {
    if (args[flag] !== undefined) params[field] = stringArg(args[flag], `--${flag}`);
  }
  if (args.skills !== undefined) {
    params.skills = stringArg(args.skills, '--skills').split(',').map(s => s.trim()).filter(Boolean);
    if (!params.skills.length || params.skills.length > 5) throw new Error('--skills 接受 1–5 个逗号分隔的技能。');
  }
  if (![params.query, params.title, params.category, params.subcategory, params.skills].some(Boolean)) throw new Error('请指定 --query、--title、--skills 或 --category。');
  if (params.query && params.title) throw new Error('--query 与 --title 不能同时使用。');
  for (const [key, values] of Object.entries({ sort:['recency','relevance','client_total_charge','client_rating'], job_type:['fixed','hourly'], experience_level:['entry_level','intermediate','expert'] })) {
    if (params[key] !== undefined && !values.includes(params[key])) throw new Error(`${key} 不在支持的选项内。`);
  }
  if (params.sort === 'relevance' && (params.title || params.skills || params.category || params.subcategory)) throw new Error('相关性排序仅适用于允许的搜索条件。');
  for (const [flag, field] of Object.entries({'proposals-max':'proposals_max','proposals-min':'proposals_min','client-hires-min':'client_hires_min'})) {
    if (args[flag] !== undefined) params[field] = integerArg(args[flag], `--${flag}`, 0, Number.MAX_SAFE_INTEGER);
  }
  for (const [flag, field] of Object.entries({'budget-min':'budget_min','budget-max':'budget_max','rate-min':'rate_min','rate-max':'rate_max'})) {
    if (args[flag] === undefined) continue;
    const value = Number(args[flag]);
    if (typeof args[flag] === 'boolean' || !Number.isFinite(value) || value <= 0) throw new Error(`--${flag} 必须是正数。`);
    params[field] = value;
  }
  for (const [flag, field] of Object.entries({'verified-payment-only':'verified_payment_only','full-details':'include_full_details'})) {
    if (args[flag] === undefined) continue;
    if (args[flag] !== true) throw new Error(`--${flag} 必须是独立开关。`);
    params[field] = true;
  }
  return params;
}

export async function run(args) {
  const params = searchParams(args);
  const result = await readFreelancer(args, call => call('find_jobs', 'search', params));
  if (!Array.isArray(result.jobs) || result.jobs.length > params.limit || result.jobs.some(job => !job.id || !job.title || !job.url)) throw new Error('职位搜索结果缺少有效条目或超出请求数量。');
  return printJson({ ...result, requested: params });
}
