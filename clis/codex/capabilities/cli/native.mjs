import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { readYaml } from '../../../_shared/capabilities/registry.mjs';

function invocation() {
  const configured = process.env.UPA_CODEX_CLI;
  if (configured) {
    if (!isAbsolute(configured)) throw new Error('UPA_CODEX_CLI 须为独立 CLI 可执行文件的绝对路径。');
    return { file: configured, prefix: [] };
  }
  if (process.platform === 'win32' && process.env.APPDATA) {
    const packageDir = join(process.env.APPDATA,'npm','node_modules','@openai','codex');
    const vendor = join(packageDir,'node_modules','@openai','codex-win32-x64','vendor','x86_64-pc-windows-msvc','bin','codex.exe');
    if(process.arch==='x64'&&existsSync(vendor))return {file:vendor,prefix:[]};
    const wrapper = join(packageDir,'bin','codex.js');
    if (existsSync(wrapper)) return { file: process.execPath, prefix: [wrapper] };
  }
  return { file: process.platform === 'win32' ? 'codex.exe' : 'codex', prefix: [] };
}

export function native(args, { input, timeout = 60_000, interactive = false, allowPartial = false } = {}) {
  const {file,prefix} = invocation();
  const child = spawnSync(file,[...prefix,...args],{input,timeout,encoding:'utf8',windowsHide:!interactive,maxBuffer:64*1024*1024,stdio:interactive?'inherit':[input===undefined?'ignore':'pipe','pipe','pipe']});
  if (child.error&&!allowPartial) throw new Error(`Codex CLI 调用异常（${child.error.code ?? child.error.message}）。`);
  return {code:child.status??1,stdout:child.stdout?.trim()??'',stderr:child.stderr?.trim()??'',error:child.error?.code??null};
}

export function version() {
  const result=native(['--version']);
  const match=/^codex-cli\s+(\S+)$/.exec(result.stdout);
  if(result.code!==0||!match)throw new Error('无法读取独立 Codex CLI 版本。');
  return match[1];
}

export function requireVersion(context) {
  const source=readYaml(join(context.directory,'implementations.yaml')).sources;
  const expected=source[context.implementation.sources[0].ref].version;
  const actual=version();
  if(actual!==expected)throw new Error(`独立 Codex CLI 版本变化（登记 ${expected}，实际 ${actual}）。请登记并复验。`);
  return actual;
}

export function authStatus() {
  const result=native(['login','status']);
  const output=[result.stdout,result.stderr].filter(Boolean).join('\n');
  const match=/^Logged in using (.+)$/m.exec(output);
  return {loggedIn:result.code===0&&!!match,method:match?.[1]??null,exitCode:result.code};
}

export function parseExecution(result, expectedId, fork = false) {
  const events=[];
  for(const line of result.stdout.split(/\r?\n/).filter(Boolean)){
    try{events.push(JSON.parse(line));}catch(error){if(!result.error)throw error;}
  }
  const start=events.find(event=>event.type==='thread.started');
  const completed=events.filter(event=>event.type==='turn.completed');
  const messages=events.filter(event=>event.type==='item.completed'&&event.item?.type==='agent_message').map(event=>event.item.text);
  // 流中的 error 可能是重试或诊断消息，turn.failed 才是任务的终态失败。
  const failed=events.some(event=>event.type==='turn.failed');
  const diagnostics=events.filter(event=>event.type==='error'||(event.type==='item.completed'&&event.item?.type==='error'));
  const id=start?.thread_id;
  const targetMatched=typeof id==='string'&&/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(id)&&(!expectedId||(fork?id!==expectedId:id===expectedId));
  return {status:result.code===0&&!result.error&&completed.length===1&&!failed&&targetMatched&&messages.length?'completed':'pending-confirmation',threadId:id??null,response:messages.at(-1)??null,events:events.length,turnCompleted:completed.length===1,toolItems:events.filter(event=>event.type==='item.completed'&&!['agent_message','reasoning','error'].includes(event.item?.type)).map(event=>event.item?.type),diagnosticCount:diagnostics.length,targetMatched,exitCode:result.code,reason:result.error??null,usage:completed.at(-1)?.usage??null};
}
