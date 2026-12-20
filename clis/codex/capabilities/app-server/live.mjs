import { setTimeout as delay } from 'node:timers/promises';
import { options, print, prompt, threadId } from '../lib/input.mjs';
import { withServer } from './client.mjs';
import { readTurnItems, requireAccount, targetThread, userText } from './reference.mjs';

export async function run(args,context) {
  const steer=context.ability.slug==='steer_turn';
  options(args,['transport','socket','thread','turn','account','exec',...(steer?['prompt','prompt-file']:[])]);
  if(args.transport!=='proxy')throw new Error('实时控制须显式连接共享 App Server（--transport proxy）。');
  const id=threadId(args.thread),turn=threadId(args.turn),input=steer?prompt(args):null;
  return withServer(context,args,async client=>{
    await requireAccount(client,args);
    const target=await targetThread(client,id);
    if(target.archived||target.thread.status?.type!=='active')throw new Error('共享 App Server 未确认指定会话处于活动状态。');
    const current=await client.request('thread/turns/list',{threadId:id,limit:1,sortDirection:'desc'});
    if(current.data?.[0]?.id!==turn||current.data[0].status!=='inProgress')throw new Error('实际运行中的 turn 与指定目标不一致。');
    const baseline=steer?new Set((await readTurnItems(client,id,turn)).map(item=>item.id)):null;
    if(!args.exec){print({status:'dry-run',threadId:id,turnId:turn,action:context.ability.slug});return 0;}
    try{
      if(steer)await client.request('turn/steer',{threadId:id,expectedTurnId:turn,input:[{type:'text',text:input}]});
      else await client.request('turn/interrupt',{threadId:id,turnId:turn});
      for(let i=0;i<5;i++){
        if(i)await delay(1000);
        if(steer&&(await readTurnItems(client,id,turn)).some(item=>!baseline.has(item.id)&&userText(item)===input)){
          print({status:'completed',threadId:id,turnId:turn,resultVerified:true});return 0;
        }
        if(!steer){const result=await client.request('thread/turns/list',{threadId:id,limit:1,sortDirection:'desc'});if(result.data?.[0]?.id===turn&&result.data[0].status==='interrupted'){print({status:'completed',threadId:id,turnId:turn,resultVerified:true});return 0;}}
      }
      throw new Error('共享服务尚未回读确认目标 turn 的变更。');
    }catch(error){print({status:'pending-confirmation',threadId:id,turnId:turn,reason:error.message});return 3;}
  });
}
