// 凭据与 access token。两条路：
//   1) 服务账号：JSON 密钥签 JWT 换 token，不需要同意屏幕、不会 7 天过期（推荐）
//   2) OAuth 用户授权：refresh token 换 token（同意屏幕处于 Testing 时 7 天过期）
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { createHash, createSign, randomUUID } from 'node:crypto';
import { acquireRecoverableLock } from '../../../_shared/capabilities/recoverable-lock.mjs';
import { httpFetch } from './http.mjs';

const SECRET_DIR = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
const DIR = join(SECRET_DIR, 'MarketingAutomation', 'secrets');

export const secretsPath = () =>
  process.env.CWS_SECRETS || join(DIR, 'cws-oauth.json');
export const serviceAccountPath = () =>
  process.env.CWS_SA_KEY || join(DIR, 'cws-service-account.json');

const SCOPE_WRITE = 'https://www.googleapis.com/auth/chromewebstore';

const b64url = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// 服务账号：本地签 RS256 JWT，去 Google 换 1 小时有效的 access token。
async function tokenFromServiceAccount(sa, p) {
  if (!sa.client_email || !sa.private_key) {
    const err = new Error(`服务账号密钥不完整（缺 client_email / private_key）：${p}`);
    err.code = 'BAD_CREDENTIALS';
    throw err;
  }
  const iat = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: SCOPE_WRITE,
    aud: 'https://oauth2.googleapis.com/token',
    iat,
    exp: iat + 3600,
  }));
  const signingInput = `${header}.${claims}`;
  const signature = createSign('RSA-SHA256').update(signingInput).sign(sa.private_key);
  const assertion = `${signingInput}.${b64url(signature)}`;

  const res = await httpFetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const j = await res.json();
  if (!res.ok || !j.access_token) {
    const err = new Error(`服务账号换 token 失败（HTTP ${res.status}）：${j.error || ''} ${j.error_description || ''}`.trim());
    err.code = 'SA_TOKEN_FAILED';
    err.hint = '常见原因：API 未启用、服务账号邮箱还没加到开发者后台的「账号」里、或密钥被删。';
    throw err;
  }
  return { token: j.access_token, ttl: j.expires_in ?? 3600, source: 'service-account' };
}

function readCredential(p) {
  if (!existsSync(p)) {
    const err = new Error(`没有找到凭据：${p}\n任选其一：\n  · 服务账号：node auth-sa.mjs --key <下载的 json>\n  · 用户授权：node auth.mjs --client-id <id> --client-secret <secret> --scope write`);
    err.code = 'NO_CREDENTIALS';
    throw err;
  }
  return readFileSync(p, 'utf8');
}

function validateSecrets(s,p) {
  if (!s.client_id || !s.client_secret || !s.refresh_token) {
    const err = new Error(`凭据文件不完整（缺 client_id / client_secret / refresh_token）：${p}`);
    err.code = 'BAD_CREDENTIALS';
    throw err;
  }
  return s;
}

export function readSecrets() {
  const p = secretsPath();
  return validateSecrets(JSON.parse(readCredential(p)),p);
}

async function tokenFromRefreshToken(s) {
  const r = await httpFetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: s.client_id,
      client_secret: s.client_secret,
      refresh_token: s.refresh_token,
      grant_type: 'refresh_token',
    }),
  });
  const j = await r.json();
  if (!r.ok || !j.access_token) {
    const err = new Error(`刷新 token 失败（HTTP ${r.status}）：${j.error || ''} ${j.error_description || ''}`.trim());
    err.code = j.error === 'invalid_grant' ? 'REFRESH_TOKEN_REVOKED' : 'TOKEN_REFRESH_FAILED';
    if (err.code === 'REFRESH_TOKEN_REVOKED') {
      err.message += '\nrefresh token 已失效（改密码、撤权、或同意屏幕是 Testing 满 7 天）。改用服务账号可彻底避开这条。';
    }
    throw err;
  }
  return { token: j.access_token, ttl: j.expires_in ?? 3600, source: 'refresh-token' };
}

export function credentialCacheKey(source, raw) {
  return createHash('sha256').update(source).update('\0').update(raw).digest('hex');
}

function cachedToken(path) {
  let cached = null;
  try {
    if (existsSync(path)) cached = JSON.parse(readFileSync(path, 'utf8'));
  } catch { /* 缓存损坏时从现有凭据重新换取。 */ }
  return cached?.access_token && cached.expires_at > Date.now() + 60_000 ? cached.access_token : null;
}

export async function getAccessToken({ forceRefresh = false } = {}) {
  const service = existsSync(serviceAccountPath());
  const credentialPath = service ? serviceAccountPath() : secretsPath();
  const raw = readCredential(credentialPath);
  const credentials = JSON.parse(raw);
  const source = service ? 'service-account' : 'refresh-token';
  if (!service) validateSecrets(credentials,credentialPath);
  else if (!credentials.client_email || !credentials.private_key) throw Object.assign(new Error(`服务账号密钥不完整：${credentialPath}`),{code:'BAD_CREDENTIALS'});
  const path = join(DIR,'token-cache',`${credentialCacheKey(source,raw)}.json`);
  const existing = !forceRefresh && cachedToken(path);
  if (existing) return existing;
  mkdirSync(dirname(path), { recursive: true });
  const release = acquireRecoverableLock(`${path}.lock`);
  try {
    const rechecked = !forceRefresh && cachedToken(path);
    if (rechecked) return rechecked;
    const got = service ? await tokenFromServiceAccount(credentials,credentialPath) : await tokenFromRefreshToken(credentials);
    const temporary = `${path}.${randomUUID()}.tmp`;
    try {
      writeFileSync(temporary,JSON.stringify({access_token:got.token,source:got.source,expires_at:Date.now()+got.ttl*1000}),{encoding:'utf8',mode:0o600,flag:'wx'});
      renameSync(temporary,path);
    } finally { if (existsSync(temporary)) unlinkSync(temporary); }
    return got.token;
  } finally { release(); }
}
