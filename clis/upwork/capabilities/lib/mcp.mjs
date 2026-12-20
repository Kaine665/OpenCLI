import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { auth, UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { dataPath } from '../../../_shared/capabilities/data-paths.mjs';
import { acquireRecoverableLock } from '../../../_shared/capabilities/recoverable-lock.mjs';

export const endpoint = 'https://mcp.upwork.com/mcp';
const callbackPort = 58671;
const callbackUrl = `http://127.0.0.1:${callbackPort}/callback`;
const credentials = () => dataPath('credentials', 'upwork', 'oauth.json');

class LocalOAuthProvider {
  constructor(interactive) {
    this.interactive = interactive;
    this.path = credentials();
    this.data = existsSync(this.path) ? JSON.parse(readFileSync(this.path, 'utf8')) : {};
    this.redirectUrl = callbackUrl;
    this.clientMetadata = { client_name: 'Universal Platform Adapter', redirect_uris: [callbackUrl], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' };
  }
  save() {
    mkdirSync(dirname(this.path), { recursive: true });
    const temp = `${this.path}.${randomUUID()}.tmp`;
    try {
      writeFileSync(temp, JSON.stringify(this.data), { encoding: 'utf8', mode: 0o600, flag: 'wx' });
      renameSync(temp, this.path);
    } finally { if (existsSync(temp)) unlinkSync(temp); }
  }
  state() { this.nonce = randomBytes(32).toString('hex'); return this.nonce; }
  clientInformation() { return this.data.client; }
  saveClientInformation(client) { this.data.client = client; this.save(); }
  tokens() { return this.data.tokens; }
  saveTokens(tokens) { this.data.tokens = tokens; this.save(); this.tokenUpdates = (this.tokenUpdates ?? 0) + 1; }
  discoveryState() { return this.data.discovery; }
  saveDiscoveryState(discovery) { this.data.discovery = discovery; this.save(); }
  saveCodeVerifier(verifier) { this.verifier = verifier; }
  codeVerifier() { return this.verifier; }
  invalidateCredentials(scope) {
    if (scope === 'all') this.data = {};
    else if (scope === 'verifier') this.verifier = undefined;
    else delete this.data[scope];
    this.save();
  }
  redirectToAuthorization(url) {
    if (!this.interactive) throw new Error('Upwork 授权需要人工完成。请运行 upa upwork login。');
    if (url.protocol !== 'https:' || !(url.hostname === 'upwork.com' || url.hostname.endsWith('.upwork.com'))) throw new Error('授权地址不属于官方 Upwork 域名。');
    if (process.platform === 'win32') {
      execFileSync('powershell.exe', ['-NoProfile', '-Command', 'Start-Process -FilePath $env:UPA_UPWORK_AUTH_URL'], { env: { ...process.env, UPA_UPWORK_AUTH_URL: url.href }, windowsHide: true, stdio: 'ignore' });
    } else {
      execFileSync(process.platform === 'darwin' ? 'open' : 'xdg-open', [url.href], { stdio: 'ignore' });
    }
    this.redirected = true;
    adapterOutput.error('已打开 Upwork 官方授权页。请登录并授权，等待浏览器显示授权完成。');
  }
}

async function callbackServer(provider) {
  let timer;
  let finish;
  const result = new Promise(resolve => { finish = resolve; });
  const server = createServer((req, res) => {
    const url = new URL(req.url, callbackUrl);
    if (url.pathname !== '/callback' || url.searchParams.get('state') !== provider.nonce) {
      res.writeHead(400).end('Invalid authorization callback.');
      return;
    }
    const issuer = url.searchParams.get('iss');
    const discovery = provider.discoveryState();
    const expectedIssuer = discovery?.authorizationServerMetadata?.issuer ?? discovery?.authorizationServerUrl;
    if (issuer && issuer !== expectedIssuer) {
      res.writeHead(400).end('Unexpected authorization issuer.');
      return;
    }
    const code = url.searchParams.get('code');
    res.writeHead(code ? 200 : 400, { 'Content-Type': 'text/plain; charset=utf-8' }).end(code ? 'Upwork authorization received. Return to UPA.' : 'Upwork authorization was declined. Return to UPA.');
    finish(code ? { code } : { error: '用户拒绝了 Upwork 授权或授权失败。' });
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(callbackPort, '127.0.0.1', resolve); });
  return { result, startTimeout() { timer = setTimeout(() => finish({ error: '等待 Upwork 授权超时。' }), 15 * 60_000); }, close() { clearTimeout(timer); server.close(); } };
}

export async function withMcp(action, { interactive = false, refresh = false } = {}) {
  const lockPath = join(dirname(credentials()), 'oauth.lock');
  mkdirSync(dirname(lockPath), { recursive: true });
  let release;
  try { release = acquireRecoverableLock(lockPath); }
  catch (error) { if (error.code === 'ELOCKED') throw new Error(`Upwork 授权或调用锁尚不可用：${error.message}。锁位置：${lockPath}`); throw error; }
  let callback;
  let client;
  try {
    const provider = new LocalOAuthProvider(interactive);
    let refreshEvidence;
    if (refresh) {
      const previous = provider.tokens();
      if (!previous?.refresh_token) throw new Error('当前没有可用的 Upwork refresh token，请运行 upa upwork login。');
      const result = await auth(provider, { serverUrl: endpoint });
      const renewed = provider.tokens();
      if (result !== 'AUTHORIZED' || !provider.tokenUpdates || !renewed?.access_token) throw new Error('未收到 Upwork 令牌刷新成功的证据。');
      refreshEvidence = { refreshed: true, accessTokenChanged: previous.access_token !== renewed.access_token, refreshTokenAvailable: Boolean(renewed.refresh_token), expiresInSeconds: renewed.expires_in ?? null };
    }
    if (interactive) callback = await callbackServer(provider);
    const transport = () => new StreamableHTTPClientTransport(new URL(endpoint), { authProvider: provider });
    client = new Client({ name: 'Universal Platform Adapter', version: '0.1.0' });
    let connection = transport();
    try { await client.connect(connection); }
    catch (error) {
      if (!callback || !provider.redirected || !(error instanceof UnauthorizedError)) {
        if (error.cause?.code) throw new Error(`Upwork MCP 连接失败：${error.message} (${error.cause.code})`, {cause:error});
        throw error;
      }
      callback.startTimeout();
      const response = await callback.result;
      if (response.error) throw new Error(response.error);
      await connection.finishAuth(response.code);
      await client.close();
      client = new Client({ name: 'Universal Platform Adapter', version: '0.1.0' });
      connection = transport();
      await client.connect(connection);
    }
    return await action(client, refreshEvidence);
  } finally {
    try { if (client) await client.close(); }
    finally { callback?.close(); release(); }
  }
}

export async function listTools(client) {
  const tools = [];
  const seen = new Set();
  let cursor;
  do {
    const page = await client.listTools(cursor ? { cursor } : {});
    tools.push(...page.tools);
    cursor = page.nextCursor;
    if (cursor && seen.has(cursor)) throw new Error('Upwork 工具列表分页游标重复。');
    if (cursor) seen.add(cursor);
  } while (cursor);
  return tools;
}
