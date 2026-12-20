import { randomUUID } from 'node:crypto';
import { options, print, prompt, text, threadId } from '../lib/input.mjs';
import { withServer } from './client.mjs';
import { allPages, readThread, requireAccount, targetThread } from './reference.mjs';

function queueText(item) {return item?.input?.filter(part=>part.type==='text').map(part=>part.text).join('');}

export async function run(args,context) {
  const slug=context.ability.slug;
  const extra=slug==='rename_thread'?['name']:slug==='queue_message'?['prompt','prompt-file','expect-model']:slug==='remove_queued_message'?['queue-id']:[];
  options(args,['thread','account','transport','socket','exec','confirm-idle',...extra]);
  const id=threadId(args.thread);
  return withServer(context,args,async client=>{
    const identity=await requireAccount(client,args);
    const before=await targetThread(client,id);
    if(slug==='queue_message'&&args['expect-model']!==undefined&&before.thread.model!==text(args['expect-model'],'expect-model'))throw new Error('目标会话实际模型与 --expect-model 不一致，已阻止排队。');
    const promptText=slug==='queue_message'?prompt(args):null;
    const name=slug==='rename_thread'?text(args.name,'name'):null;
    const queueId=slug==='remove_queued_message'?text(args['queue-id'],'queue-id'):null;
    const queue=queueId?await allPages(client,'thread/queue/list',{threadId:id}):null;
    if(queueId&&queue.filter(item=>item.id===queueId).length!==1)throw new Error('目标排队消息不存在或不唯一。');
    if(before.archived&&['rename_thread','queue_message','remove_queued_message','fork_thread'].includes(slug))throw new Error('目标已归档，请先恢复。');
    if(before.thread.status?.type==='active'&&['archive_thread','fork_thread'].includes(slug))throw new Error('目标会话正在运行，请等待空闲。');
    const preview={provider:'app-server',threadId:id,action:slug,name,queueId,promptCharacters:promptText===null?null:[...promptText].length,archived:before.archived,observedStatus:before.thread.status?.type??null,model:before.thread.model??null,mayAutoExecute:slug==='queue_message'};
    if(!args.exec){print({status:'dry-run',...preview});return 0;}
    if(before.thread.status?.type==='notLoaded'&&['archive_thread','fork_thread'].includes(slug)&&args['confirm-idle']!==true)throw new Error('请确认目标会话空闲并指定 --confirm-idle。');
    let submissionId=null,newId=null;
    try{
      switch(slug){
        case 'rename_thread': {
          await client.request('thread/name/set',{threadId:id,name});
          if((await readThread(client,id)).name!==name)throw new Error('会话名称回读不一致。');break;
        }
        case 'archive_thread':
        case 'unarchive_thread': {
          const archive=slug==='archive_thread';
          if(before.archived!==archive)await client.request(archive?'thread/archive':'thread/unarchive',{threadId:id});
          if((await targetThread(client,id)).archived!==archive)throw new Error('归档状态回读不一致。');break;
        }
        case 'fork_thread': {
          const fork=await client.request('thread/fork',{threadId:id,excludeTurns:true,ephemeral:false,approvalPolicy:'never',sandbox:'read-only'});
          newId=threadId(fork.thread?.id);
          if(newId===id)throw new Error('分叉返回原会话 ID。');
          const observed=await readThread(client,newId);
          if(observed.forkedFromId!==id)throw new Error('分叉来源回读不一致。');break;
        }
        case 'queue_message': {
          const token=randomUUID();
          const result=await client.request('thread/queue/add',{threadId:id,clientUserMessageId:token,input:[{type:'text',text:promptText}]});
          submissionId=result.queuedSubmission?.id;
          if(!submissionId)throw new Error('排队命令未返回提交 ID。');
          const after=await allPages(client,'thread/queue/list',{threadId:id});
          if(after.filter(item=>item.id===submissionId&&item.clientUserMessageId===token&&queueText(item)===promptText).length!==1)throw new Error('无法回读唯一排队消息，可能已开始处理。');break;
        }
        case 'remove_queued_message': {
          await client.request('thread/queue/delete',{threadId:id,queuedSubmissionId:queueId});
          const after=await allPages(client,'thread/queue/list',{threadId:id});
          if(after.some(item=>item.id===queueId))throw new Error('目标排队消息仍然存在。');
          if(queue.some(item=>item.id!==queueId&&!after.some(other=>other.id===item.id)))throw new Error('其他排队消息也发生变化，须核对。');break;
        }
        default:throw new Error('未知会话管理能力。');
      }
      if(await requireAccount(client,args)!==identity)throw new Error('执行后账号发生变化。');
      print({status:'completed',...preview,name,submissionId,newThreadId:newId,resultVerified:true});return 0;
    }catch(error){print({status:'pending-confirmation',...preview,submissionId,newThreadId:newId,reason:error.message,retry:'先核对现有会话或排队状态，避免重复操作。'});return 3;}
  });
}
