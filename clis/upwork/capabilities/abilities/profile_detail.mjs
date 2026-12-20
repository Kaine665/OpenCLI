import { printJson, readFreelancer } from '../lib/read.mjs';

export async function run(args) {
  const data = await readFreelancer(args, call => call('get_profile', 'get'));
  if (!data.data?.personId || typeof data.data.personalData?.title !== 'string') throw new Error('个人资料缺少实际账号标识或标题。');
  return printJson(data);
}
