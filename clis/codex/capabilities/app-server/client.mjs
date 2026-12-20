import { spawn, spawnSync } from 'node:child_process';
import { isAbsolute, join } from 'node:path';
import { createInterface } from 'node:readline';
import { readYaml } from '../../../_shared/capabilities/registry.mjs';

export function executable() {
  const configured=process.env.UPA_CODEX_APP_SERVER;
  if(configured&&!isAbsolute(configured))throw new Error('UPA_CODEX_APP_SERVER 须为 App Server 可执行文件绝对路径。');
  return configured||(process.platform==='win32'?'codex.exe':'codex');
}

export function serverVersion() {
  const result=spawnSync(executable(),['--version'],{encoding:'utf8',windowsHide:true,timeout:15_000});
  const match=/^codex-cli\s+(\S+)$/.exec(result.stdout?.trim()??'');
  if(result.error||result.status!==0||!match)throw new Error('无法读取 App Server 可执行文件版本。');
  return match[1];
}

export function requireVersion(context) {
  const sources=readYaml(join(context.directory,'implementations.yaml')).sources;
  const expected=sources[context.implementation.sources[0].ref].version;
  const actual=serverVersion();
  if(actual!==expected)throw new Error(`App Server 版本变化（登记 ${expected}，实际 ${actual}）。请登记并复验。`);
  return actual;
}

export class AppServerClient {
  constructor({transport='stdio',socket}={}) {
    if(!['stdio','proxy'].includes(transport))throw new Error('--transport 须为 stdio 或 proxy。');
    if(socket!==undefined&&(transport!=='proxy'||typeof socket!=='string'||!isAbsolute(socket)))throw new Error('--socket 须为 proxy 控制套接字的绝对路径。');
    this.transport=transport;
    this.nextId=0;
    this.pending=new Map();
    this.completed=new Map();
    this.waiters=new Map();
    this.child=spawn(executable(),['app-server',...(transport==='proxy'?['proxy',...(socket?['--sock',socket]:[])]:['--stdio'])],{windowsHide:true,stdio:['pipe','pipe','pipe']});
    this.child.stderr.resume();
    this.child.stdin.on('error',error=>this.fail(error));
    this.child.on('error',error=>this.fail(error));
    this.child.on('exit',code=>this.fail(new Error(`App Server ${transport} 连接结束（退出码 ${code ?? 'unknown'}）。`)));
    this.reader=createInterface({input:this.child.stdout});
    this.reader.on('line',line=>this.receive(line));
  }

  fail(error) {
    if(this.failure)return;
    this.failure=error;
    for(const item of [...this.pending.values(),...this.waiters.values()]){clearTimeout(item.timer);item.reject(error);}
    this.pending.clear();this.waiters.clear();
  }

  receive(line) {
    let message;
    try{message=JSON.parse(line);}catch{this.fail(new Error('App Server 返回无法解析的 JSONL。'));return;}
    if(message.method&&message.id!==undefined){
      this.send({id:message.id,error:{code:-32601,message:'UPA does not grant interactive approvals or service requests automatically'}});
      return;
    }
    if(message.id!==undefined&&this.pending.has(message.id)){
      const item=this.pending.get(message.id);this.pending.delete(message.id);clearTimeout(item.timer);
      if(message.error)item.reject(new Error(`${item.method}: ${message.error.message}`));else item.resolve(message.result);
      return;
    }
    if(message.method==='turn/completed'){
      const {threadId,turn}=message.params??{};
      if(!threadId||!turn?.id)return;
      const key=`${threadId}:${turn.id}`;
      this.completed.set(key,turn);
      const waiter=this.waiters.get(key);
      if(waiter){this.waiters.delete(key);clearTimeout(waiter.timer);waiter.resolve(turn);}
    }
  }

  send(message) {
    if(this.failure)throw this.failure;
    this.child.stdin.write(JSON.stringify(message)+'\n');
  }

  request(method,params={},timeout=60_000) {
    if(this.failure)return Promise.reject(this.failure);
    const id=++this.nextId;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{this.pending.delete(id);reject(new Error(`${method} 请求超时。`));},timeout);
      this.pending.set(id,{method,resolve,reject,timer});
      try{this.send({id,method,params});}catch(error){clearTimeout(timer);this.pending.delete(id);reject(error);}
    });
  }

  async initialize() {
    await this.request('initialize',{clientInfo:{name:'upa_codex',title:'Universal Platform Adapter',version:'0.1.0'},capabilities:{experimentalApi:true}},15_000);
    this.send({method:'initialized'});
  }

  waitTurn(threadId,turnId,timeout) {
    const key=`${threadId}:${turnId}`;
    if(this.completed.has(key))return Promise.resolve(this.completed.get(key));
    if(this.failure)return Promise.reject(this.failure);
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{this.waiters.delete(key);reject(new Error('等待指定 turn 完成超时。'));},timeout);
      this.waiters.set(key,{resolve,reject,timer});
    });
  }

  close() {
    this.fail(new Error('App Server 客户端连接已关闭。'));
    this.reader.close();this.child.stdin.end();
    // 只结束本次创建的 stdio 服务或 proxy 子进程，不管理其他 App Server 生命周期。
    if(this.child.exitCode===null)this.child.kill();
  }
}

export async function withServer(context,args,action) {
  requireVersion(context);
  const client=new AppServerClient({transport:args.transport,socket:args.socket});
  try{await client.initialize();return await action(client);}finally{client.close();}
}
