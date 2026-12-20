import { readFileSync } from 'node:fs';
import { printJson, readFreelancer, stringArg } from '../lib/read.mjs';

export function validateProfileChanges(input) {
  if (!input || typeof input!=='object' || Array.isArray(input) || !Object.keys(input).length) throw new Error('资料修改草稿必须是非空 JSON 对象。');
  for (const key of Object.keys(input)) if (!['title','overview','skills'].includes(key)) throw new Error(`暂不支持资料字段：${key}`);
  const result={};
  if (input.title!==undefined) {
    result.title=stringArg(input.title,'title');
    if ([...result.title].length>70) throw new Error('Upwork 资料标题最多 70 字符。');
  }
  if (input.overview!==undefined) result.overview=stringArg(input.overview,'overview');
  if (input.skills!==undefined) {
    if (!Array.isArray(input.skills) || input.skills.length>20 || input.skills.some(item=>typeof item!=='string'||!item.trim()) || new Set(input.skills.map(item=>item.trim().toLowerCase())).size!==input.skills.length) throw new Error('skills 必须为最多 20 个互不重复的技能名称。');
    result.skills=input.skills.map(item=>item.trim());
  }
  return result;
}

export async function run(args) {
  if(args.exec) throw new Error('当前资料草稿仅进行本地审阅。');
  const proposed=validateProfileChanges(JSON.parse(readFileSync(stringArg(args.file,'--file'),'utf8').replace(/^\uFEFF/,'')));
  const {data}=await readFreelancer(args,call=>call('get_profile','get'));
  if(!data?.personId||!data.personalData||!Array.isArray(data.skills)) throw new Error('无法确认当前个人资料。');
  const before={title:data.personalData.title??null,overview:data.personalData.description??null,skills:data.skills.map(skill=>skill.prettyName)};
  const changes=Object.fromEntries(Object.entries(proposed).map(([key,value])=>[key,{before:before[key],after:value}]));
  return printJson({mode:'local-preview',changes,requires_user_confirmation:true});
}
