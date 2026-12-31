'use strict';

/**
 * Spada Code project routes — workspace file access + git helpers.
 * Only the ./workspace directory inside this project is exposed.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const WORKSPACE = path.join(__dirname, '..', 'workspace');
const SKIP = new Set(['node_modules', '.git', '__pycache__', '.venv', 'dist', 'build', '.DS_Store']);
const MAX_TREE_DEPTH = 5;

function safeJoin(rel) {
  const cleaned = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const abs = path.resolve(WORKSPACE, cleaned);
  if (abs !== WORKSPACE && !abs.startsWith(WORKSPACE + path.sep)) {
    throw new Error('路径超出工作区范围');
  }
  return abs;
}

function relOf(abs) {
  return path.relative(WORKSPACE, abs).replace(/\\/g, '/') || '.';
}

function buildTree(dir, depth) {
  if (depth > MAX_TREE_DEPTH) return [];
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  entries = entries.filter((e) => !SKIP.has(e.name));
  entries.sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1));
  return entries.map((e) => {
    const abs = path.join(dir, e.name);
    const rel = relOf(abs);
    if (e.isDirectory()) {
      return { name: e.name, path: rel, type: 'dir', children: buildTree(abs, depth + 1) };
    }
    let size = 0;
    try { size = fs.statSync(abs).size; } catch { /* ignore */ }
    return { name: e.name, path: rel, type: 'file', size };
  });
}

function runGit(args) {
  const r = spawnSync('git', args, { cwd: WORKSPACE, encoding: 'utf8', timeout: 15000 });
  if (r.error) throw new Error(`无法执行 git：${r.error.message}`);
  return { code: r.status, stdout: (r.stdout || '').trim(), stderr: (r.stderr || '').trim() };
}

function gitStatus() {
  const inside = runGit(['rev-parse', '--is-inside-work-tree']);
  if (inside.code !== 0) return { repo: false, changes: [], branch: '' };
  const branchRun = runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
  const statusRun = runGit(['status', '--porcelain']);
  const changes = statusRun.stdout
    .split('\n')
    .filter(Boolean)
    .map((line) => ({
      status: line.slice(0, 2).trim(),
      path: line.slice(3).replace(/^"|"$/g, '').split(' -> ').pop(),
    }))
    .filter((c) => c.path);
  return { repo: true, branch: branchRun.code === 0 ? branchRun.stdout : '', changes };
}

function gitCommit(message) {
  const status = gitStatus();
  if (!status.repo) return { ok: false, error: '工作区还不是 Git 仓库，请先初始化' };
  if (!status.changes.length) return { ok: false, error: '没有可提交的变更' };
  const msg = String(message || '').trim();
  if (!msg) return { ok: false, error: '请填写提交说明' };
  runGit(['add', '-A']);
  const commit = runGit(['commit', '-m', msg]);
  if (commit.code !== 0) {
    return { ok: false, error: commit.stderr || commit.stdout || 'git commit 失败' };
  }
  return { ok: true, output: [commit.stdout, commit.stderr].filter(Boolean).join('\n') };
}

module.exports = async function routes(req, res, url, ctx) {
  const { json } = ctx;
  const p = url.pathname;

  if (p === '/api/workspace' && req.method === 'GET') {
    json(res, 200, { root: 'workspace', abs: WORKSPACE, exists: fs.existsSync(WORKSPACE) });
    return true;
  }

  if (p === '/api/fs/tree' && req.method === 'GET') {
    if (!fs.existsSync(WORKSPACE)) fs.mkdirSync(WORKSPACE, { recursive: true });
    json(res, 200, { root: 'workspace', tree: buildTree(WORKSPACE, 0) });
    return true;
  }

  if (p === '/api/fs/read' && req.method === 'GET') {
    try {
      const abs = safeJoin(url.searchParams.get('path'));
      const st = fs.statSync(abs);
      if (!st.isFile()) throw new Error('不是文件');
      if (st.size > 2 * 1024 * 1024) throw new Error('文件超过 2MB，无法在编辑器打开');
      json(res, 200, { path: relOf(abs), content: fs.readFileSync(abs, 'utf8'), size: st.size });
    } catch (e) {
      json(res, 404, { error: e.message });
    }
    return true;
  }

  if (p === '/api/fs/write' && req.method === 'POST') {
    try {
      const body = await ctx.readJson(req);
      const abs = safeJoin(body.path);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      const tmp = `${abs}.spada-tmp-${Date.now()}`;
      fs.writeFileSync(tmp, String(body.content ?? ''), 'utf8');
      fs.renameSync(tmp, abs);
      json(res, 200, { ok: true, path: relOf(abs), bytes: Buffer.byteLength(String(body.content ?? ''), 'utf8') });
    } catch (e) {
      json(res, 400, { error: e.message });
    }
    return true;
  }

  if (p === '/api/git/status' && req.method === 'GET') {
    try {
      json(res, 200, gitStatus());
    } catch (e) {
      json(res, 200, { repo: false, changes: [], warning: e.message });
    }
    return true;
  }

  if (p === '/api/git/init' && req.method === 'POST') {
    try {
      const r = runGit(['init']);
      json(res, r.code === 0 ? 200 : 400, { ok: r.code === 0, output: r.stdout || r.stderr });
    } catch (e) {
      json(res, 400, { ok: false, error: e.message });
    }
    return true;
  }

  if (p === '/api/git/commit' && req.method === 'POST') {
    try {
      const body = await ctx.readJson(req);
      const result = gitCommit(body.message);
      json(res, result.ok ? 200 : 400, result);
    } catch (e) {
      json(res, 400, { ok: false, error: e.message });
    }
    return true;
  }

  return false;
};
