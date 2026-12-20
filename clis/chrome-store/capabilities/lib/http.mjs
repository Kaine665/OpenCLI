// HTTP 出口：这台机器靠系统代理上网，Node 默认不走代理，会 ENOTFOUND。
// 这里统一探测代理并用 undici 的 fetch；没代理时退化成直连。
import { fetch as undiciFetch, ProxyAgent } from 'upa-undici';
import { execFileSync } from 'node:child_process';

let proxyUrl = null;
let agent = null;
let probed = false;

function probeProxy() {
  if (probed) return proxyUrl;
  probed = true;
  const env = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
  if (env) { proxyUrl = env; return proxyUrl; }
  if (process.platform === 'win32') {
    try {
      const out = execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'], { encoding: 'utf8' });
      const enabled = /ProxyEnable\s+REG_DWORD\s+0x1/i.test(out);
      const server = out.match(/ProxyServer\s+REG_SZ\s+(\S+)/i);
      if (enabled && server) {
        const s = server[1].includes('=') ? (server[1].split(';').find(p => p.startsWith('https=')) || '').slice(6) : server[1];
        if (s) proxyUrl = s.startsWith('http') ? s : `http://${s}`;
      }
    } catch { /* 读不到就直连 */ }
  }
  return proxyUrl;
}

export function proxyInfo() {
  return { proxy: probeProxy(), via: probeProxy() ? 'proxy' : 'direct' };
}

export async function httpFetch(url, init = {}) {
  const p = probeProxy();
  if (p) {
    if (!agent) agent = new ProxyAgent(p);
    return undiciFetch(url, { ...init, dispatcher: agent });
  }
  return undiciFetch(url, init);
}
