import { homedir } from 'node:os';
import { join, posix, win32 } from 'node:path';

export function dataRoot({ env = process.env, platform = process.platform, home = homedir() } = {}) {
  const path = platform === 'win32' ? win32 : posix;
  if (env.UPA_DATA_DIR) {
    if (!path.isAbsolute(env.UPA_DATA_DIR)) throw new Error('UPA_DATA_DIR 必须是独立运行目录的绝对路径。');
    return path.normalize(env.UPA_DATA_DIR);
  }
  if (platform === 'win32') {
    const local = env.LOCALAPPDATA && path.isAbsolute(env.LOCALAPPDATA) ? env.LOCALAPPDATA : path.join(home, 'AppData', 'Local');
    return path.join(local, 'UniversalPlatformAdapter');
  }
  const state = env.XDG_STATE_HOME && path.isAbsolute(env.XDG_STATE_HOME) ? env.XDG_STATE_HOME : path.join(home, '.local', 'state');
  return path.join(state, 'upa');
}

export function dataPath(...parts) { return join(dataRoot(), ...parts); }
