// 将回读取证失败与业务状态不符分开，避免把空响应解释为外部操作成功。
export function assessWriteResult(observed, matches) {
  if (observed == null) return { status: 'unconfirmed', code: 3 };
  return matches(observed) ? { status: 'verified', code: 0 } : { status: 'mismatch', code: 3 };
}

export function deletionReadState(response) {
  if ([404, 410].includes(response?.status)) return 'missing';
  if (response?.status === 200 && response.json) return 'present';
  return 'unconfirmed';
}

export async function observeWriteResult(read, matches, { attempts = 1, wait = async () => {} } = {}) {
  let result = assessWriteResult(null, matches);
  let observed = null;
  for (let i = 0; i < attempts; i++) {
    try { observed = await read(); } catch { observed = null; }
    result = assessWriteResult(observed, matches);
    if (result.code === 0) break;
    if (i + 1 < attempts) await wait();
  }
  return { ...result, observed };
}
