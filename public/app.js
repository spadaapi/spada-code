/* Spada Code — AI pair-programming cockpit (vanilla JS, zero dependencies) */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const LS = { settings: 'spada-code:settings' };
  const DEFAULT_CFG = { baseUrl: '', apiKey: '', apiStyle: 'openai', model: '', temperature: 0.3, maxTokens: 4096, topP: 1, system: '' };
  let cfg = { ...DEFAULT_CFG, ...loadJSON(LS.settings, {}) };
  let serverCfg = {};
  function loadJSON(k, f) { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } }
  function saveJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* quota */ } }
  function isConfigured() { return Boolean(cfg.baseUrl && cfg.model) && location.protocol.startsWith('http'); }

  /* ------------------------- roles ------------------------- */
  const ROLES = [
    { id: 'architect', name: '架构师', icon: '◇', desc: '先给方案与取舍，再动代码：画清模块边界、数据流与风险。', system: '你是一位务实的软件架构师。先用要点给出方案、模块边界与取舍，再给必要的代码或接口定义。' },
    { id: 'coder', name: '编码', icon: '⌘', desc: '直接产出可运行的完整代码，用完整文件覆盖的方式给出修改。', system: '你是一位高效的程序员。直接给出完整可运行的文件内容（放在一个 ``` 代码块里），文件路径写在代码块前一行，不要省略已有代码。' },
    { id: 'reviewer', name: '审查', icon: '◎', desc: '只找真问题：正确性、边界条件、安全与可维护性，按严重程度排序。', system: '你是一位严格的代码审查者。按严重程度列出问题（阻塞/建议/ nit），每条给出原因与修改建议，不做风格说教。' },
    { id: 'tester', name: '测试', icon: '✓', desc: '为改动补齐单元测试与边界用例，输出可直接运行的测试文件。', system: '你是一位测试工程师。为给定代码补充 unittest/pytest 测试，覆盖正常路径与边界条件，输出完整测试文件。' },
    { id: 'docs', name: '文档', icon: '¶', desc: '写 README、函数文档与变更说明，保持简洁准确。', system: '你是一位技术写作者。输出简洁准确的中文文档，包含用途、用法、参数说明与示例。' },
  ];

  /* ------------------------- demo workspace ------------------------- */
  const DEMO_FILES = {
    'README.md': '# tiny-calc\n\nA deliberately small Python package used as the sample workspace for Spada Code.\n\n## Run tests\n\n```bash\npython -m unittest discover -s tests\n```\n',
    'src/calculator.py': '"""A tiny calculator with a running history."""\n\nHISTORY = []\n\n\ndef add(a, b):\n    result = a + b\n    HISTORY.append(("add", a, b, result))\n    return result\n\n\ndef subtract(a, b):\n    result = a - b\n    HISTORY.append(("subtract", a, b, result))\n    return result\n\n\ndef multiply(a, b):\n    result = a * b\n    HISTORY.append(("multiply", a, b, result))\n    return result\n\n\ndef divide(a, b):\n    result = a / b\n    HISTORY.append(("divide", a, b, result))\n    return result\n\n\ndef last_result():\n    return HISTORY[-1][-1] if HISTORY else None\n',
    'src/utils.py': '"""Formatting helpers for the tiny-calc package."""\n\n\ndef format_number(value, digits=2):\n    if isinstance(value, float):\n        return f"{value:.{digits}f}".rstrip("0").rstrip(".")\n    return str(value)\n\n\ndef format_expression(op, a, b, result):\n    symbols = {"add": "+", "subtract": "-", "multiply": "*", "divide": "/"}\n    return f"{format_number(a)} {symbols.get(op, op)} {format_number(b)} = {format_number(result)}"\n',
    'tests/test_calculator.py': 'import unittest\n\nfrom src.calculator import add, divide, multiply, subtract\n\n\nclass CalculatorTest(unittest.TestCase):\n    def test_add(self):\n        self.assertEqual(add(2, 3), 5)\n\n    def test_subtract(self):\n        self.assertEqual(subtract(10, 4), 6)\n\n    def test_multiply(self):\n        self.assertEqual(multiply(6, 7), 42)\n\n    def test_divide(self):\n        self.assertEqual(divide(9, 3), 3)\n\n\nif __name__ == "__main__":\n    unittest.main()\n',
  };

  const FIXED_CALC = '"""A tiny calculator with a running history."""\n\nHISTORY = []\n\n\ndef add(a, b):\n    result = a + b\n    HISTORY.append(("add", a, b, result))\n    return result\n\n\ndef subtract(a, b):\n    result = a - b\n    HISTORY.append(("subtract", a, b, result))\n    return result\n\n\ndef multiply(a, b):\n    result = a * b\n    HISTORY.append(("multiply", a, b, result))\n    return result\n\n\ndef divide(a, b):\n    if b == 0:\n        return None\n    result = a / b\n    HISTORY.append(("divide", a, b, result))\n    return result\n\n\ndef last_result():\n    return HISTORY[-1][-1] if HISTORY else None\n';
  const FIXED_TEST = 'import unittest\n\nfrom src.calculator import add, divide, multiply, subtract\n\n\nclass CalculatorTest(unittest.TestCase):\n    def test_add(self):\n        self.assertEqual(add(2, 3), 5)\n\n    def test_subtract(self):\n        self.assertEqual(subtract(10, 4), 6)\n\n    def test_multiply(self):\n        self.assertEqual(multiply(6, 7), 42)\n\n    def test_divide(self):\n        self.assertEqual(divide(9, 3), 3)\n\n    def test_divide_by_zero(self):\n        self.assertIsNone(divide(9, 0))\n        self.assertIsNone(divide(0, 0))\n\n\nif __name__ == "__main__":\n    unittest.main()\n';

  /* ------------------------- state ------------------------- */
  let fileMap = { ...DEMO_FILES };          // path -> content
  let tree = null;                          // backend tree or derived demo tree
  let openTabs = ['src/calculator.py', 'src/utils.py'];
  let activeFile = 'src/calculator.py';
  let changed = new Map([['src/calculator.py', 'M'], ['tests/test_calculator.py', 'M']]);
  let savedContent = { ...DEMO_FILES };
  let backendAvailable = false;
  let gitRepo = true;
  let role = 'coder';
  let busy = false;
  let messages = [
    {
      role: 'user', content: '给 `src/calculator.py` 的 `divide` 加上除零保护（返回 None），并补上对应的单元测试。',
      ts: '09:41',
    },
    {
      role: 'assistant', ts: '09:41',
      content: '在 `divide` 里先判断 `b == 0` 并返回 `None`，不再抛异常；测试补一条 `test_divide_by_zero`。\n\n修改后的 `src/calculator.py`：',
      patch: { target: 'src/calculator.py', lang: 'python', code: FIXED_CALC, applied: false },
      after: '对应的测试文件同样补上了 `test_divide_by_zero`，应用后可在终端执行 `python -m unittest discover -s tests` 验证。',
    },
  ];

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, 2400);
  }
  function now() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
  }
  function term(type, text) {
    const box = $('#termBody');
    const row = document.createElement('div');
    row.className = 'term-line ' + type;
    row.innerHTML = `<span class="t">[${now()}]</span>${esc(text)}`;
    box.appendChild(row);
    box.scrollTop = box.scrollHeight;
  }

  /* ------------------------- tree ------------------------- */
  function demoTree() {
    const root = [];
    for (const p of Object.keys(fileMap)) {
      const parts = p.split('/');
      let list = root;
      let cur = '';
      parts.forEach((name, i) => {
        cur = cur ? `${cur}/${name}` : name;
        if (i === parts.length - 1) {
          list.push({ name, path: cur, type: 'file' });
        } else {
          let dir = list.find((n) => n.type === 'dir' && n.name === name);
          if (!dir) { dir = { name, path: cur, type: 'dir', children: [] }; list.push(dir); }
          list = dir.children;
        }
      });
    }
    return root;
  }

  function fileIcon(name) {
    if (name.endsWith('.py')) return '🐍';
    if (name.endsWith('.js') || name.endsWith('.ts')) return 'JS';
    if (name.endsWith('.md')) return 'M↓';
    if (name.endsWith('.json')) return '{}';
    return '·';
  }

  function treeHtml(nodes, depth = 0) {
    return nodes.map((n) => {
      if (n.type === 'dir') {
        return `<div class="tree-row dir" data-dir="${esc(n.path)}" style="padding-left:${8 + depth * 12}px"><span class="tw open">▸</span><span class="ic">📁</span>${esc(n.name)}</div>
          <div class="tree-children" data-children="${esc(n.path)}">${treeHtml(n.children || [], depth + 1)}</div>`;
      }
      const mod = changed.has(n.path) ? `<span class="mod">${esc(changed.get(n.path))}</span>` : '';
      return `<div class="tree-row file ${n.path === activeFile ? 'active' : ''}" data-file="${esc(n.path)}" style="padding-left:${8 + depth * 12}px"><span class="tw"></span><span class="ic">${fileIcon(n.name)}</span>${esc(n.name)}${mod}</div>`;
    }).join('');
  }

  function renderTree() {
    $('#tree').innerHTML = treeHtml(tree || demoTree());
  }

  /* ------------------------- editor ------------------------- */
  function langOf(path) {
    if (path.endsWith('.py')) return 'Python';
    if (path.endsWith('.js')) return 'JavaScript';
    if (path.endsWith('.md')) return 'Markdown';
    if (path.endsWith('.json')) return 'JSON';
    return 'Plain Text';
  }

  function renderTabs() {
    $('#tabs').innerHTML = openTabs.map((p) => {
      const name = p.split('/').pop();
      const dirty = fileMap[p] !== savedContent[p];
      return `<div class="tab ${p === activeFile ? 'active' : ''}" data-tab="${esc(p)}">
        <span class="ft">${fileIcon(name)}</span>${esc(name)}
        ${dirty ? '<span class="mod-dot"></span>' : ''}<span class="x" data-close="${esc(p)}">✕</span>
      </div>`;
    }).join('');
  }

  function updateGutter() {
    const code = $('#code');
    const lines = code.value.split('\n').length;
    if (updateGutter._n === lines) return;
    updateGutter._n = lines;
    let html = '';
    for (let i = 1; i <= lines; i++) html += `<div${i === 1 ? ' class="cur"' : ''}>${i}</div>`;
    $('#gutter').innerHTML = html;
  }

  function updateCursor() {
    const ta = $('#code');
    const pos = ta.selectionStart || 0;
    const before = ta.value.slice(0, pos);
    const lines = before.split('\n');
    $('#cursorInfo').textContent = `Ln ${lines.length}, Col ${lines[lines.length - 1].length + 1}`;
  }

  function updateFileState() {
    const dirty = fileMap[activeFile] !== savedContent[activeFile];
    const el = $('#fileState');
    el.textContent = dirty ? '未保存' : '已保存';
    el.style.color = dirty ? 'var(--yellow)' : 'var(--green)';
  }

  function openFile(path) {
    if (!(path in fileMap)) return;
    if (!openTabs.includes(path)) openTabs.push(path);
    activeFile = path;
    const ta = $('#code');
    ta.value = fileMap[path];
    updateGutter._n = -1;
    updateGutter();
    updateCursor();
    updateFileState();
    $('#langInfo').textContent = langOf(path);
    $('#code').scrollTop = 0;
    renderTabs();
    renderTree();
    renderAttach();
  }

  function setActiveFile(path) { openFile(path); }

  async function saveActive(logToTerm = false) {
    const ta = $('#code');
    fileMap[activeFile] = ta.value;
    if (fileMap[activeFile] !== savedContent[activeFile]) {
      changed.set(activeFile, changed.get(activeFile) || 'M');
    }
    savedContent[activeFile] = fileMap[activeFile];
    if (backendAvailable) {
      try {
        await fetch('/api/fs/write', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: activeFile, content: fileMap[activeFile] }),
        });
      } catch (e) {
        toast('写入工作区失败：' + e.message);
      }
    }
    if (logToTerm) term('ok', `已保存 ${activeFile}（${fileMap[activeFile].split('\n').length} 行）`);
    updateFileState();
    renderTabs();
    renderTree();
    renderGit();
  }

  /* ------------------------- git ------------------------- */
  function renderGit() {
    const box = $('#gitChanges');
    if (!changed.size) {
      box.innerHTML = '<div class="git-empty">工作区干净，没有待提交的变更</div>';
    } else {
      box.innerHTML = [...changed.entries()].map(([p, st]) =>
        `<div class="git-item" data-git-file="${esc(p)}"><span class="st ${st === 'A' ? 'add' : ''}">${esc(st)}</span><span class="p">${esc(p)}</span></div>`).join('');
    }
    $('#gitBadge').textContent = String(changed.size);
    $('#sbChanges').textContent = `${changed.size} 个变更`;
    $('#sbBranch').textContent = `⎇ ${$('#wsBranch').textContent || 'main'}${changed.size ? '*' : ''}`;
    $('#btnInitGit').hidden = !backendAvailable || gitRepo;
  }

  async function commit() {
    const msg = $('#commitMsg').value.trim();
    if (!changed.size) { toast('没有待提交的变更'); return; }
    if (!msg) { $('#commitMsg').focus(); toast('请填写提交说明'); return; }
    if (backendAvailable && gitRepo) {
      try {
        const res = await fetch('/api/git/commit', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: msg }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) { toast(data.error || '提交失败'); term('err', data.error || 'git commit 失败'); return; }
        term('ok', `$ git commit -m "${msg}"\n${(data.output || '').split('\n')[0]}`);
      } catch (e) { toast('提交失败：' + e.message); return; }
    } else {
      term('cmd', `$ git add -A && git commit -m "${msg}"`);
      term('ok', `[main ${Math.random().toString(16).slice(2, 9)}] ${msg} · ${changed.size} file(s) changed`);
    }
    changed.clear();
    $('#commitMsg').value = '';
    renderGit();
    renderTree();
    $('#gitHint').textContent = '更改已提交，工作区干净';
    toast('已提交');
  }

  async function initGit() {
    if (!backendAvailable) return;
    try {
      const res = await fetch('/api/git/init', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) { toast(data.error || '初始化失败'); return; }
      gitRepo = true; renderGit(); toast('已初始化 Git 仓库');
    } catch (e) { toast('初始化失败：' + e.message); }
  }

  /* ------------------------- chat rendering ------------------------- */
  function md(text) {
    const blocks = [];
    let t = String(text || '').replace(/```(\w+)?[ \t]*\n?([\s\S]*?)```/g, (m, lang, code) => {
      blocks.push({ lang: lang || '', code: code.replace(/\n$/, '') });
      return `\n@@B${blocks.length - 1}@@\n`;
    });
    t = esc(t);
    const out = [];
    let list = false;
    for (const raw of t.split('\n')) {
      const line = raw.trimEnd();
      const bm = line.trim().match(/^@@B(\d+)@@$/);
      if (bm) { if (list) { out.push('</ul>'); list = false; } const b = blocks[+bm[1]]; out.push(`<pre style="margin:6px 0;padding:8px 10px;background:#0a0e14;border:1px solid var(--line);border-radius:7px;overflow-x:auto;font-family:var(--mono);font-size:11.5px;color:#cfe0f5">${esc(b.code)}</pre>`); continue; }
      let m;
      if ((m = line.match(/^###\s+(.*)/))) { out.push(`<p><strong>${inline(m[1])}</strong></p>`); continue; }
      if ((m = line.match(/^\s*[-*]\s+(.*)/))) { if (!list) { out.push('<ul style="margin:4px 0;padding-left:16px">'); list = true; } out.push(`<li>${inline(m[1])}</li>`); continue; }
      if (!line.trim()) { if (list) { out.push('</ul>'); list = false; } continue; }
      if (list) { out.push('</ul>'); list = false; }
      out.push(`<p>${inline(line)}</p>`);
    }
    if (list) out.push('</ul>');
    return out.join('');
  }
  function inline(s) {
    return s
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  }

  function patchHtml(msg, mi) {
    const p = msg.patch;
    if (!p) return '';
    const lines = p.code.split('\n').length;
    const applied = p.applied;
    return `<div class="patch-card" data-patch="${mi}">
      <div class="patch-head"><b>${esc(p.target)}</b><span>完整文件 · ${lines} 行 · ${esc(p.lang)}</span></div>
      <pre>${esc(p.code)}</pre>
      <div class="patch-actions">
        <span class="target">应用到工作区</span>
        <button class="ghost" data-copy-patch="${mi}">复制</button>
        <button data-apply="${mi}" ${applied ? 'disabled' : ''}>${applied ? '✓ 已应用' : '应用补丁'}</button>
      </div>
    </div>`;
  }

  function renderChat() {
    const box = $('#chat');
    if (!messages.length) {
      box.innerHTML = '<div class="git-empty" style="padding:18px 4px">向 AI 描述你的任务，例如「给 utils.py 的 format_number 加上负数处理」。</div>';
      return;
    }
    box.innerHTML = messages.map((m, i) => {
      if (m.role === 'user') {
        return `<div class="cmsg user"><div class="who">你 · ${esc(m.ts || '')}</div><div class="txt">${md(m.content)}</div></div>`;
      }
      return `<div class="cmsg assistant">
        <div class="who">${ROLES.find((r) => r.id === (m.roleId || role))?.icon || '⌘'} ${ROLES.find((r) => r.id === (m.roleId || role))?.name || '助手'} · ${esc(m.ts || '')}${m.streaming ? ' · 生成中…' : ''}</div>
        <div class="txt">${md(m.content || '')}${m.streaming ? '<span style="display:inline-block;width:6px;height:12px;background:var(--blue);vertical-align:-1px;margin-left:2px"></span>' : ''}</div>
        ${patchHtml(m, i)}
        ${m.after ? `<div class="txt" style="color:var(--muted)">${md(m.after)}</div>` : ''}
      </div>`;
    }).join('');
    box.scrollTop = box.scrollHeight;
  }

  function renderAttach() {
    const on = $('#ctxCurrent').checked;
    $('#attach').innerHTML = on && activeFile ? `<span class="attach-chip">@${esc(activeFile)}</span>` : '';
  }

  function renderRoles() {
    $('#roleChips').innerHTML = ROLES.map((r) => `<button class="role-chip ${r.id === role ? 'on' : ''}" data-role="${r.id}">${r.icon} ${r.name}</button>`).join('');
    const r = ROLES.find((x) => x.id === role);
    $('#roleDesc').textContent = r.desc;
    $('#roleBadge').textContent = r.name;
    $('#agentModel').textContent = `· ${cfg.model || '未配置模型'}`;
  }

  function renderHeader() {
    $('#modelChip').textContent = `model: ${cfg.model || '—'}`;
    const chip = $('#statusChip');
    chip.classList.toggle('live', isConfigured());
    chip.querySelector('em').textContent = isConfigured() ? '已连接' : '演示模式';
  }

  function renderAll() {
    renderHeader();
    renderRoles();
    renderTree();
    renderTabs();
    renderGit();
    renderChat();
    renderAttach();
    updateFileState();
  }

  /* ------------------------- patch apply ------------------------- */
  function applyPatch(mi) {
    const msg = messages[mi];
    if (!msg || !msg.patch || msg.patch.applied) return;
    const target = msg.patch.target;
    if (!(target in fileMap) && !msg.patch.allowNew) {
      msg.patch.target = activeFile;
    }
    const path = msg.patch.target;
    const before = (fileMap[path] || '').split('\n').length;
    fileMap[path] = msg.patch.code;
    if (!openTabs.includes(path)) openTabs.push(path);
    activeFile = path;
    changed.set(path, (path in savedContent) ? 'M' : 'A');
    msg.patch.applied = true;
    term('cmd', `$ apply patch → ${path}`);
    term('ok', `已写入 ${path}（${before} 行 → ${msg.patch.code.split('\n').length} 行）`);
    if (backendAvailable) {
      fetch('/api/fs/write', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path, content: msg.patch.code }) }).catch(() => {});
    }
    savedContent[path] = msg.patch.code;
    openFile(path);
    // keep a predictable demo git state
    if (path === 'src/calculator.py') changed.set('tests/test_calculator.py', 'M');
    renderAll();
    toast(`补丁已应用到 ${path}`);
  }

  /* ------------------------- chat send ------------------------- */
  async function callChat(messagesPayload, system, onDelta) {
    const res = await fetch('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseUrl: cfg.baseUrl, apiKey: cfg.apiKey, apiStyle: cfg.apiStyle, model: cfg.model, temperature: Number(cfg.temperature), maxTokens: Number(cfg.maxTokens), topP: Number(cfg.topP), system, messages: messagesPayload, stream: true }),
    });
    if (!res.ok) { let m = `HTTP ${res.status}`; try { m = (await res.json()).error || m; } catch { /* */ } throw new Error(m); }
    const ctype = res.headers.get('content-type') || '';
    if (ctype.includes('application/json')) { const d = await res.json(); if (d.error) throw new Error(d.error); onDelta(d.content || ''); return d.content || ''; }
    const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = ''; let full = '';
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        let data; try { data = JSON.parse(payload); } catch { continue; }
        const delta = data.type === 'content_block_delta' ? (data.delta?.text || '') : (data.choices?.[0]?.delta?.content || '');
        if (delta) { full += delta; onDelta(delta, full); }
      }
    }
    return full;
  }

  function demoReply(prompt) {
    const t = prompt.toLowerCase();
    if (t.includes('test') || t.includes('测试') || t.includes('用例')) {
      return { content: `补充测试用例，覆盖 0 作为被除数与除数的两种情况，输出完整测试文件：`, target: 'tests/test_calculator.py', code: FIXED_TEST, after: '应用后运行 `python -m unittest discover -s tests` 即可看到新增用例。' };
    }
    if (t.includes('divide') || t.includes('除零') || t.includes('calculator') || t.includes('除')) {
      return { content: '在 `divide` 开头拦截 `b == 0` 并返回 `None`，保持调用方无需 try/except。完整文件如下：', target: 'src/calculator.py', code: FIXED_CALC, after: '建议同时补上 `test_divide_by_zero` 用例（可切换到「测试」角色生成）。' };
    }
    if (t.includes('utils') || t.includes('format')) {
      const code = 'def format_number(value, digits=2):\n    if isinstance(value, float):\n        text = f"{abs(value):.{digits}f}".rstrip("0").rstrip(".")\n        return ("-" if value < 0 else "") + text\n    return str(value)\n';
      return { content: '修复负数在去尾零时丢失符号的问题，完整文件如下：', target: 'src/utils.py', code, after: '负号的判断放在字符串处理之前，避免 `-0.0` 被格式化成 `0`。' };
    }
    return { content: `已根据工作区当前文件理解你的需求：「${prompt}」。\n\n- 先定位涉及的函数与调用方\n- 保持已有函数签名不变，只做最小改动\n- 修改完成后建议补充一条覆盖边界输入的单元测试\n\n需要我直接给出完整文件内容时，请说明目标文件名。`, code: null };
  }

  async function send() {
    if (busy) return;
    const ta = $('#prompt');
    const text = ta.value.trim();
    if (!text) return;
    const roleDef = ROLES.find((r) => r.id === role);
    messages.push({ role: 'user', content: text, ts: now().slice(0, 5) });
    ta.value = '';
    const msg = { role: 'assistant', roleId: role, content: '', ts: now().slice(0, 5), streaming: true };
    messages.push(msg);
    busy = true;
    renderChat();
    term('info', `→ ${roleDef.name}角色请求：${text.slice(0, 40)}`);

    const attach = $('#ctxCurrent').checked && activeFile && fileMap[activeFile]
      ? `\n\n当前文件 ${activeFile}：\n\`\`\`\n${fileMap[activeFile]}\n\`\`\`` : '';
    const summary = Object.keys(fileMap).map((p) => `- ${p} (${fileMap[p].split('\n').length} 行)`).join('\n');

    try {
      let full = '';
      let patch = null;
      let after = '';
      if (isConfigured()) {
        const system = `${roleDef.system}\n\n工作区文件：\n${summary}\n\n回复修改时用一个完整文件代码块，并在代码块前一行标明目标文件路径（如 src/calculator.py）。${cfg.system ? '\n' + cfg.system : ''}`;
        const payload = messages.filter((m) => !m.streaming && !m.patch || m.patch).slice(-8).map((m) => {
          if (m.role === 'user') return { role: 'user', content: m.content + (m === messages[messages.length - 2] ? attach : '') };
          return { role: 'assistant', content: (m.content || '') + (m.patch ? `\n\`\`\`${m.patch.lang}\n${m.patch.code}\n\`\`\`` : '') };
        });
        full = await callChat(payload, system, (delta, all) => {
          msg.content = all;
          msg.streaming = false;
          renderChat();
          msg.streaming = true;
        });
        full = full || msg.content;
        msg.content = full.replace(/```[\s\S]*?```/g, (block) => block).trim();
        const m = full.match(/```(\w+)?\s*\n([\s\S]*?)```/);
        if (m) {
          const before = full.slice(0, m.index).trim();
          after = full.slice(m.index + m[0].length).trim();
          const fm = full.match(/(?:^|\n|\s)((?:src|tests|lib|app|docs)\/[A-Za-z0-9_./-]+\.[A-Za-z0-9]+)/);
          patch = { target: fm ? fm[1] : activeFile, lang: m[1] || 'python', code: m[2].replace(/\n$/, ''), applied: false };
          msg.content = before || `已生成 ${patch.target} 的修改：`;
          msg.after = after;
        }
      } else {
        const demo = demoReply(text);
        const fullText = demo.code ? demo.content : demo.content;
        for (let i = 0; i < fullText.length; i += 3) {
          msg.content += fullText.slice(i, i + 3);
          renderChat();
          await sleep(10);
        }
        if (demo.code) {
          patch = { target: demo.target, lang: 'python', code: demo.code, applied: false };
          msg.after = demo.after;
        }
        await sleep(120);
      }
      if (patch) msg.patch = patch;
    } catch (err) {
      msg.content = `**请求失败**：${err.message}\n\n请检查「接口与模型」中的接口地址、密钥、模型名称后重试。`;
      term('err', `请求失败：${err.message}`);
    } finally {
      msg.streaming = false;
      busy = false;
      renderChat();
      renderAll();
    }
  }

  /* ------------------------- settings ------------------------- */
  function openSettings() {
    $('#cfgBaseUrl').value = cfg.baseUrl || '';
    $('#cfgApiStyle').value = cfg.apiStyle;
    $('#cfgApiKey').value = cfg.apiKey || '';
    $('#cfgModel').value = cfg.model || '';
    $('#cfgTemperature').value = cfg.temperature;
    $('#cfgTopP').value = cfg.topP;
    $('#cfgMaxTokens').value = cfg.maxTokens;
    $('#cfgSystem').value = cfg.system || '';
    $('#lblTemp').textContent = Number(cfg.temperature).toFixed(1);
    $('#lblTopP').textContent = Number(cfg.topP).toFixed(2).replace(/0$/, '');
    $('#settingsMsg').textContent = ''; $('#settingsMsg').className = 'modal-msg';
    $('#settingsModal').hidden = false;
  }
  function readForm() {
    return {
      baseUrl: $('#cfgBaseUrl').value.trim(), apiStyle: $('#cfgApiStyle').value, apiKey: $('#cfgApiKey').value.trim(),
      model: $('#cfgModel').value.trim(), temperature: Number($('#cfgTemperature').value), topP: Number($('#cfgTopP').value),
      maxTokens: Number($('#cfgMaxTokens').value) || 4096, system: $('#cfgSystem').value.trim(),
    };
  }
  async function fetchModels() {
    const f = readForm();
    const msg = $('#settingsMsg');
    msg.textContent = '正在拉取模型列表…'; msg.className = 'modal-msg';
    try {
      const res = await fetch('/api/models', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ baseUrl: f.baseUrl, apiKey: f.apiKey, apiStyle: f.apiStyle }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      $('#modelList').innerHTML = (data.models || []).map((m) => `<option value="${esc(m)}"></option>`).join('');
      if (data.models?.length && !$('#cfgModel').value) $('#cfgModel').value = data.models[0];
      msg.textContent = `已获取 ${data.models.length} 个模型`; msg.className = 'modal-msg ok';
    } catch (err) { msg.textContent = `拉取失败：${err.message}`; msg.className = 'modal-msg err'; }
  }
  async function testConn() {
    const f = readForm();
    const msg = $('#settingsMsg');
    msg.textContent = '正在测试连接…'; msg.className = 'modal-msg';
    try {
      const res = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, messages: [{ role: 'user', content: 'ping' }], maxTokens: 16, temperature: 0, stream: false }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      msg.textContent = `连接成功：${String(data.content || '').slice(0, 36) || 'OK'}`; msg.className = 'modal-msg ok';
    } catch (err) { msg.textContent = `连接失败：${err.message}`; msg.className = 'modal-msg err'; }
  }
  function saveCfg() {
    cfg = { ...cfg, ...readForm() };
    saveJSON(LS.settings, cfg);
    $('#settingsModal').hidden = true;
    renderAll();
    toast('设置已保存');
  }

  /* ------------------------- events ------------------------- */
  function bind() {
    $('#tree').addEventListener('click', (e) => {
      const dir = e.target.closest('.tree-row.dir');
      if (dir) {
        const kids = $(`[data-children="${CSS.escape(dir.dataset.dir)}"]`);
        if (kids) {
          const collapsed = kids.classList.toggle('collapsed');
          dir.querySelector('.tw').classList.toggle('open', !collapsed);
        }
        return;
      }
      const file = e.target.closest('.tree-row.file');
      if (file) openFile(file.dataset.file);
    });

    $('#tabs').addEventListener('click', (e) => {
      const x = e.target.closest('[data-close]');
      if (x) {
        e.stopPropagation();
        const p = x.dataset.close;
        openTabs = openTabs.filter((t) => t !== p);
        if (activeFile === p) {
          activeFile = openTabs[openTabs.length - 1] || '';
          if (activeFile) openFile(activeFile); else { $('#code').value = ''; updateGutter(); }
        }
        renderTabs(); renderTree();
        return;
      }
      const tab = e.target.closest('[data-tab]');
      if (tab) openFile(tab.dataset.tab);
    });

    $('#code').addEventListener('input', () => {
      if (!activeFile) return;
      fileMap[activeFile] = $('#code').value;
      updateGutter();
      updateCursor();
      updateFileState();
      renderTabs();
      renderAttach();
    });
    $('#code').addEventListener('scroll', () => { $('#gutter').scrollTop = $('#code').scrollTop; });
    $('#code').addEventListener('keyup', updateCursor);
    $('#code').addEventListener('click', updateCursor);
    $('#code').addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveActive(true);
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        const ta = e.target;
        const s = ta.selectionStart;
        ta.setRangeText('    ', s, ta.selectionEnd, 'end');
        ta.dispatchEvent(new Event('input'));
      }
    });
    $('#code').addEventListener('blur', () => { if (activeFile && fileMap[activeFile] !== savedContent[activeFile]) saveActive(false); });

    $('#gitChanges').addEventListener('click', (e) => {
      const item = e.target.closest('[data-git-file]');
      if (item && fileMap[item.dataset.gitFile]) openFile(item.dataset.gitFile);
    });
    $('#btnCommit').addEventListener('click', commit);
    $('#btnInitGit').addEventListener('click', initGit);
    $('#commitMsg').addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(); });
    $('#btnRefresh').addEventListener('click', refreshWorkspace);

    $('#roleChips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-role]');
      if (!b) return;
      role = b.dataset.role;
      renderRoles();
      term('info', `已切换角色：${ROLES.find((r) => r.id === role).name}`);
    });

    $('#chat').addEventListener('click', (e) => {
      const applyBtn = e.target.closest('[data-apply]');
      if (applyBtn) { applyPatch(Number(applyBtn.dataset.apply)); return; }
      const copyBtn = e.target.closest('[data-copy-patch]');
      if (copyBtn) {
        const msg = messages[Number(copyBtn.dataset.copyPatch)];
        navigator.clipboard?.writeText(msg.patch?.code || '').then(() => toast('代码已复制')).catch(() => {});
      }
    });

    $('#ctxCurrent').addEventListener('change', renderAttach);
    $('#btnSend').addEventListener('click', send);
    $('#prompt').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    });
    $('#termClear').addEventListener('click', () => { $('#termBody').innerHTML = ''; });

    $('#btnTopSettings').addEventListener('click', openSettings);
    $('#btnCloseSettings').addEventListener('click', () => { $('#settingsModal').hidden = true; });
    $('#settingsModal').addEventListener('click', (e) => { if (e.target.id === 'settingsModal') $('#settingsModal').hidden = true; });
    $('#btnFetchModels').addEventListener('click', fetchModels);
    $('#btnTestConn').addEventListener('click', testConn);
    $('#btnSaveCfg').addEventListener('click', saveCfg);
    $('#btnResetCfg').addEventListener('click', () => {
      cfg = { ...DEFAULT_CFG, ...(serverCfg.defaultBaseUrl ? { baseUrl: serverCfg.defaultBaseUrl } : {}), ...(serverCfg.defaultModel ? { model: serverCfg.defaultModel } : {}) };
      localStorage.removeItem(LS.settings);
      openSettings(); renderAll(); toast('已恢复默认');
    });
    $('#cfgTemperature').addEventListener('input', (e) => { $('#lblTemp').textContent = Number(e.target.value).toFixed(1); });
    $('#cfgTopP').addEventListener('input', (e) => { $('#lblTopP').textContent = Number(e.target.value).toFixed(2).replace(/0$/, ''); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#settingsModal').hidden = true; });
  }

  /* ------------------------- workspace loading ------------------------- */
  function applyBackendTree(nodes, map) {
    tree = nodes;
    fileMap = map;
    savedContent = { ...map };
  }

  async function refreshWorkspace() {
    if (!backendAvailable) { renderAll(); return; }
    try {
      const [treeRes, statusRes] = await Promise.all([fetch('/api/fs/tree'), fetch('/api/git/status')]);
      const treeData = await treeRes.json();
      const statusData = await statusRes.json();
      const map = {};
      const paths = [];
      (function walk(nodes) { nodes.forEach((n) => { if (n.type === 'file') paths.push(n.path); else walk(n.children || []); }); })(treeData.tree || []);
      await Promise.all(paths.map(async (p) => {
        try { const r = await fetch('/api/fs/read?path=' + encodeURIComponent(p)); const d = await r.json(); if (!d.error) map[p] = d.content; } catch { /* skip */ }
      }));
      if (!Object.keys(map).length) throw new Error('empty workspace');
      applyBackendTree(treeData.tree || [], map);
      gitRepo = Boolean(statusData.repo);
      changed = new Map((statusData.changes || []).map((c) => [c.path, c.status.startsWith('?') ? 'A' : (c.status.startsWith('A') ? 'A' : 'M')]));
      if (!openTabs.some((t) => t in map)) openTabs = Object.keys(map).filter((p) => p.endsWith('.py')).slice(0, 2);
      if (!activeFile || !(activeFile in map)) activeFile = openTabs[0] || Object.keys(map)[0];
      openFile(activeFile);
      term('ok', `工作区已同步：${Object.keys(map).length} 个文件`);
      renderAll();
    } catch (e) {
      term('warn', `无法读取后端工作区（${e.message}），继续使用内置示例`);
      renderAll();
    }
  }

  async function boot() {
    bind();
    openFile('src/calculator.py');
    renderAll();
    term('info', '工作区已载入：workspace（4 个文件）');
    term('cmd', '$ git status --short');
    term('warn', ' M src/calculator.py');
    term('warn', ' M tests/test_calculator.py');
    term('info', '编码角色已就绪 · 演示模式（未配置模型接口）');
    $('#wsName').textContent = 'workspace';
    $('#wsBranch').textContent = 'main';
    if (location.protocol.startsWith('http')) {
      backendAvailable = true;
      try {
        const res = await fetch('/api/config');
        if (res.ok) {
          serverCfg = await res.json();
          if (!localStorage.getItem(LS.settings) && (serverCfg.defaultBaseUrl || serverCfg.defaultModel)) {
            cfg = { ...cfg, baseUrl: serverCfg.defaultBaseUrl || '', model: serverCfg.defaultModel || '', apiStyle: serverCfg.defaultApiStyle || 'openai' };
          }
        }
      } catch { /* ignore */ }
      await refreshWorkspace();
    }
    renderRoles();
    renderHeader();
  }

  boot();
})();
