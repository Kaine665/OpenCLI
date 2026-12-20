import { options, print, prompt, sandbox, text, threadId, timeout, workspace } from '../lib/input.mjs';
import { authStatus, native, parseExecution, requireVersion } from './native.mjs';

export async function run(args, context) {
  options(args,['thread','prompt','prompt-file','workspace','model','sandbox','timeout','confirm-idle','exec']);
  requireVersion(context);
  if(!authStatus().loggedIn)throw new Error('独立 Codex CLI 尚未登录。');
  const slug=context.ability.slug,existing=slug!=='run_task',fork=slug==='fork_task';
  const target=existing?threadId(args.thread):null;
  if(!existing&&args.thread!==undefined)throw new Error('继续或分叉已有会话请使用相应命令。');
  if(existing&&target===process.env.CODEX_THREAD_ID)throw new Error('当前正在执行本适配器的会话不能再次通过 exec 恢复。');
  const content=prompt(args),cwd=workspace(args),mode=sandbox(args),duration=timeout(args);
  const model=args.model===undefined?null:text(args.model,'model');
  const preview={provider:'cli',action:slug,threadId:target,workspace:cwd,sandbox:mode,model,promptCharacters:[...content].length};
  if(!args.exec){print({status:'dry-run',...preview});return 0;}
  if(existing&&!fork&&args['confirm-idle']!==true)throw new Error('CLI 无法独立判断桌面会话是否正在运行，请确认目标已空闲并指定 --confirm-idle。');
  const command=['-a','never','exec','-C',cwd,'--sandbox',mode,'--skip-git-repo-check','--json'];
  if(model)command.push('--model',model);
  if(existing)command.push(fork?'fork':'resume',target);
  command.push('-');
  try{
    const execution=parseExecution(native(command,{input:content,timeout:duration,allowPartial:true}),target,fork);
    print({...execution,provider:'cli',...(execution.status==='completed'?{}:{retry:'先核对会话历史和执行结果，避免重复发送。'})});
    return execution.status==='completed'?0:3;
  }catch(error){print({status:'pending-confirmation',provider:'cli',threadId:target,reason:error.message});return 3;}
}
