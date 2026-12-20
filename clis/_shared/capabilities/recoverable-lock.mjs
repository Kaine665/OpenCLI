import lockfile from 'proper-lockfile';
import { statSync, readFileSync, unlinkSync } from 'node:fs';

// 心跳更新 mtime，异常退出后允许回收过期租约。租约长于浏览器同步启动的最长等待时间。
export const LOCK_STALE_MS = 10 * 60_000;

function held(message) { return Object.assign(new Error(message),{code:'ELOCKED'}); }

export function acquireRecoverableLock(path) {
  const options = {realpath:false, stale:LOCK_STALE_MS, update:60_000};
  // 过渡版本曾使用 .lease，原版本使用 path 上的 wx 文件。新进程须同时取得两个位置。
  const releaseTransition = lockfile.lockSync(`${path}.transition`,{...options, lockfilePath:`${path}.lease`});
  try {
    let legacy;
    try { legacy=statSync(path); } catch(error) { if(error.code!=='ENOENT') throw error; }
    if(legacy?.isFile()) {
      const pidText=readFileSync(path,'utf8').trim();
      const pid=Number(pidText);
      if(!/^\d+$/.test(pidText)||!Number.isSafeInteger(pid)||pid<=0) throw held(`历史锁没有可核实的进程标识，请检查旧任务是否已退出：${path}`);
      try { process.kill(pid,0); throw held(`旧版本进程 ${pid} 仍持有锁，请稍后重试。`); }
      catch(error) { if(error.code!=='ESRCH') throw error; }
      // 仅在已确认旧 PID 退出的情况下移除历史文件；新旧进程仍竞争同一原子创建位置。
      unlinkSync(path);
    }
    const release = lockfile.lockSync(path,{...options,lockfilePath:path});
    return () => { try { release(); } finally { releaseTransition(); } };
  } catch(error) {
    releaseTransition();
    throw error;
  }
}
