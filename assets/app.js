/* Interview Academy engine. Pure JS, no deps, works on file:// and GitHub Pages. */
(function () {
  'use strict';

  // ---------- registry ----------
  var A = window.ACADEMY = window.ACADEMY || {};
  A.items = A.items || [];
  A.sources = A.sources || {};
  A.diagrams = A.diagrams || [];
  A.add = function (x) { (Array.isArray(x) ? x : [x]).forEach(function (i) { A.items.push(i); }); };
  A.addSources = function (o) { for (var k in o) A.sources[k] = o[k]; };
  A.addDiagrams = function (arr) { arr.forEach(function (d) { A.diagrams.push(d); }); };

  var BLOCKS = [
    { id: 'basics', name: 'Базовые знания: вспомнить всё', icon: '🧰', desc: 'Для новичка и для тех, кто подзабыл: сети и OSI, TCP/UDP, HTTP, REST/SOAP/gRPC, форматы, SQL, авторизация, очереди. Простым языком.' },
    { id: 'sa', name: 'Системный анализ', icon: '📐', desc: 'Требования, интеграции, моделирование данных, API, NFR, документация. Основа для Senior и Lead SA.' },
    { id: 'arch', name: 'Solution Architecture', icon: '🏗️', desc: 'Проектирование решений: распределённые системы, надёжность, данные, безопасность, trade-offs.' },
    { id: 'ai-analyst', name: 'AI: инструмент аналитика', icon: '🤖', desc: 'LLM для требований и документации, промпты, агенты в SDLC, проверка качества, риски.' },
    { id: 'ai-arch', name: 'AI: для архитектора', icon: '🧠', desc: 'LLM в продуктовых системах: RAG, агенты, guardrails, eval, стоимость и latency, LLMOps.' },
    { id: 'process', name: 'Процессы и команда', icon: '🗂️', desc: 'Scrum и Kanban, бэклог и приоритизация, оценка и story points, планирование, RACI, тестирование и дефекты, коммуникация и встречи.' },
    { id: 'lead', name: 'Lead SA и soft skills', icon: '🧭', desc: 'Управление командой аналитиков, процессы, стейкхолдеры, конфликты, найм, поведенческие вопросы.' },
    { id: 'me', name: 'Мой опыт', icon: '👤', desc: 'Легенда и STAR-истории по реальной работе Solution Architect: платформа обмена данными центр ↔ магазины. Имена заменены должностями.' }
  ];
  var ROLES = { ssa: 'Senior SA', lsa: 'Lead SA', arch: 'Solution Architect' };
  var DOMAINS = { general: 'Общее', fintech: 'Финтех', bigtech: 'BigTech', retail: 'Ритейл / кассы / платежи' };
  var TYPES = { lesson: 'Урок', case: 'Кейс', quiz: 'Квиз', deck: 'Карточки', mock: 'Мок-интервью' };
  var TYPE_ORDER = ['lesson', 'case', 'mock', 'quiz', 'deck'];

  // ---------- storage ----------
  var KEY = 'interview-academy.v1';
  var S;
  function load() {
    try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { S = {}; }
    S.cases = S.cases || {}; S.lessons = S.lessons || {}; S.quiz = S.quiz || {}; S.cards = S.cards || {}; S.mock = S.mock || {};
    S.read = S.read || {}; S.pos = S.pos || {}; S.rev = S.rev || {};
    S.recent = S.recent || []; S.filters = S.filters || { role: '', domain: '' };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Не удалось сохранить прогресс: ' + e.message); } }
  function touch(id) { S.recent = [id].concat(S.recent.filter(function (x) { return x !== id; })).slice(0, 6); save(); }

  // ---------- helpers ----------
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function byId(id) { for (var i = 0; i < A.items.length; i++) if (A.items[i].id === id) return A.items[i]; return null; }
  function block(id) { for (var i = 0; i < BLOCKS.length; i++) if (BLOCKS[i].id === id) return BLOCKS[i]; return { id: id, name: id, icon: '' }; }
  function toast(msg) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600); }
  function h(html) { $('#app').innerHTML = html; window.scrollTo(0, 0); glossify($('#app')); }

  // ---------- глоссарий: подсказки к терминам ----------
  var GL = null;
  function glIndex() {
    if (GL) return GL;
    var map = {}, forms = [];
    (A.glossary || []).forEach(function (g) {
      [g.t].concat(g.aka || []).forEach(function (f) { map[f.toLowerCase()] = g; forms.push(f); });
    });
    forms.sort(function (a, b) { return b.length - a.length; });
    var re = forms.length ? new RegExp('(^|[^A-Za-zА-Яа-яЁё0-9-])(' + forms.map(function (f) { return f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')(?![A-Za-zА-Яа-яЁё0-9])', 'g') : null;
    GL = { map: map, re: re };
    return GL;
  }
  function glTip(g) { return (g.full ? g.t + ' — ' + g.full + '. ' : '') + g.d; }
  function glossify(root) {
    var gi = glIndex(); if (!gi.re || !root || /^#\/glossary/.test(location.hash)) return;
    var seen = new Map();
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      var p = n.parentElement;
      if (!p || p.closest('code,pre,a,abbr,h1,h2,h3,button,label,textarea,.task,.flash,.memo summary,.tags,.meta,.gl-skip')) return NodeFilter.FILTER_REJECT;
      return /\S/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    } });
    var nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (n) {
      var box = n.parentElement.closest('.panel,.lsec,section') || root;
      var used = seen.get(box); if (!used) { used = {}; seen.set(box, used); }
      var txt = n.nodeValue, out = '', last = 0, m, hit = false;
      gi.re.lastIndex = 0;
      while ((m = gi.re.exec(txt))) {
        var g = gi.map[m[2].toLowerCase()];
        if (!g || used[g.t]) continue;
        // регистр важен для аббревиатур: «USE» ≠ «use»
        if (/^[A-ZА-ЯЁ0-9 -]+$/.test(g.t) && m[2] !== g.t && (g.aka || []).indexOf(m[2]) < 0) continue;
        used[g.t] = 1; hit = true;
        var st = m.index + m[1].length;
        out += esc(txt.slice(last, st)) + '<abbr class="gl" tabindex="0" data-tip="' + esc(glTip(g)) + '" aria-label="' + esc(glTip(g)) + '">' + esc(m[2]) + '</abbr>';
        last = st + m[2].length;
      }
      if (!hit) return;
      var span = document.createElement('span'); span.innerHTML = out + esc(txt.slice(last));
      n.parentNode.replaceChild(span, n);
    });
  }
  function viewGlossary(q) {
    q = decodeURIComponent(q || '');
    var list = (A.glossary || []).slice().sort(function (a, b) { return a.t.localeCompare(b.t, 'ru'); });
    var html = '<h1>📖 Глоссарий</h1><p class="muted">' + list.length + ' терминов. В уроках и кейсах термин из глоссария подчёркнут пунктиром — наведите курсор или нажмите, чтобы увидеть определение.</p>' +
      '<input id="glq" class="input" placeholder="Найти термин…" value="' + esc(q) + '" style="width:100%;max-width:420px;margin:8px 0 14px">' +
      '<div id="gllist"></div>';
    h(html);
    function draw() {
      var s = ($('#glq').value || '').toLowerCase(), cur = '', out = '';
      list.filter(function (g) { return !s || (g.t + ' ' + (g.full || '') + ' ' + g.d + ' ' + (g.aka || []).join(' ')).toLowerCase().indexOf(s) >= 0; }).forEach(function (g) {
        var L = g.t[0].toUpperCase(); if (L !== cur) { cur = L; out += '<h3 class="gl-letter">' + esc(L) + '</h3>'; }
        out += '<div class="gl-row" id="gl-' + esc(g.t) + '"><b>' + esc(g.t) + '</b>' + (g.full ? ' <span class="muted">— ' + esc(g.full) + '</span>' : '') + '<div>' + esc(g.d) + '</div></div>';
      });
      $('#gllist').innerHTML = out || '<p class="muted">Ничего не нашлось.</p>';
    }
    $('#glq').oninput = draw; draw();
  }

  // ---------- markdown (subset) ----------
  function inline(s) {
    s = esc(s);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    s = s.replace(/(^|[\s(])_([^_]+)_(?=[\s).,:;!?]|$)/g, '$1<i>$2</i>');
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, t, u) {
      if (!/^(https?:|#|diagrams\/|docs\/|sources\/)/.test(u)) return t;
      var ext = /^https?:/.test(u) ? ' target="_blank" rel="noopener"' : '';
      return '<a href="' + u + '"' + ext + '>' + t + '</a>';
    });
    return s;
  }
  function md(src) {
    if (!src) return '';
    var lines = String(src).replace(/\r/g, '').split('\n');
    // strip common indentation
    var min = 99; lines.forEach(function (l) { if (l.trim()) { var m = l.match(/^ */)[0].length; if (m < min) min = m; } });
    if (min && min < 99) lines = lines.map(function (l) { return l.slice(min); });
    var out = [], i = 0, list = null;
    function closeList() { if (list) { out.push('</' + list + '>'); list = null; } }
    while (i < lines.length) {
      var l = lines[i];
      if (/^~~~/.test(l)) {
        closeList(); var buf = []; i++;
        while (i < lines.length && !/^~~~/.test(lines[i])) { buf.push(esc(lines[i])); i++; }
        out.push('<pre><code>' + buf.join('\n') + '</code></pre>'); i++; continue;
      }
      if (/^\|/.test(l)) {
        closeList(); var rows = [];
        while (i < lines.length && /^\|/.test(lines[i])) { rows.push(lines[i]); i++; }
        var t = '<table>';
        rows.forEach(function (r, ri) {
          if (/^\|[\s:|-]+\|?$/.test(r)) return;
          var cells = r.replace(/^\||\|$/g, '').split('|');
          var tag = ri === 0 ? 'th' : 'td';
          t += '<tr>' + cells.map(function (c) { return '<' + tag + '>' + inline(c.trim()) + '</' + tag + '>'; }).join('') + '</tr>';
        });
        out.push(t + '</table>'); continue;
      }
      var m;
      if ((m = l.match(/^(#{2,4})\s+(.*)/))) { closeList(); out.push('<h4>' + inline(m[2]) + '</h4>'); i++; continue; }
      if ((m = l.match(/^>\s?(.*)/))) { closeList(); out.push('<blockquote>' + inline(m[1]) + '</blockquote>'); i++; continue; }
      if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push('<li>' + inline(m[1]) + '</li>'); i++; continue; }
      if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; } out.push('<li>' + inline(m[1]) + '</li>'); i++; continue; }
      if (!l.trim()) { closeList(); i++; continue; }
      closeList();
      var para = [l]; i++;
      while (i < lines.length && lines[i].trim() && !/^(\||~~~|#{2,4}\s|>|\s*[-*•]\s|\s*\d+[.)]\s)/.test(lines[i])) { para.push(lines[i]); i++; }
      out.push('<p>' + inline(para.join(' ')) + '</p>');
    }
    closeList();
    return '<div class="md">' + out.join('') + '</div>';
  }
  A.md = md;

  // ---------- filters ----------
  function matches(it) {
    var f = S.filters;
    if (f.role && it.roles && it.roles.indexOf(f.role) < 0) return false;
    if (f.domain && it.domain && it.domain !== f.domain && it.domain !== 'general') return false;
    return true;
  }
  function filterChips() {
    var r = '<div class="chips"><span class="muted small" style="align-self:center">Роль:</span>' +
      '<button class="chip' + (!S.filters.role ? ' on' : '') + '" data-f="role" data-v="">Все</button>';
    for (var k in ROLES) r += '<button class="chip' + (S.filters.role === k ? ' on' : '') + '" data-f="role" data-v="' + k + '">' + ROLES[k] + '</button>';
    r += '</div><div class="chips"><span class="muted small" style="align-self:center">Домен:</span>' +
      '<button class="chip' + (!S.filters.domain ? ' on' : '') + '" data-f="domain" data-v="">Все</button>';
    for (var d in DOMAINS) if (d !== 'general') r += '<button class="chip' + (S.filters.domain === d ? ' on' : '') + '" data-f="domain" data-v="' + d + '">' + DOMAINS[d] + '</button>';
    return r + '</div>';
  }
  function bindChips() {
    document.querySelectorAll('.chip[data-f]').forEach(function (b) {
      b.onclick = function () { S.filters[b.dataset.f] = b.dataset.v; save(); route(); };
    });
  }

  // ---------- progress ----------
  function itemDone(it) {
    if (it.type === 'case') { var c = S.cases[it.id]; return !!(c && c.done); }
    if (it.type === 'lesson') { var l = S.lessons[it.id]; return !!(l && l.done); }
    if (it.type === 'quiz') return !!S.quiz[it.id];
    if (it.type === 'mock') return !!(S.mock[it.id] && S.mock[it.id].runs && S.mock[it.id].runs.length);
    if (it.type === 'deck') { var n = 0; it.cards.forEach(function (c, i) { var s = S.cards[it.id + ':' + i]; if (s && s.box >= 3) n++; }); return n === it.cards.length; }
    return false;
  }
  function itemPct(it) {
    if (it.type === 'lesson') { var lp = lessonParts(it); return lp.done ? 100 : lp.pct; }
    if (it.type === 'case') { var c = S.cases[it.id]; if (!c) return 0; if (c.done) return 100; return Math.round(100 * Object.keys(c.revealed || {}).length / it.stages.length); }
    if (it.type === 'quiz') { var q = S.quiz[it.id]; return q ? q.best : 0; }
    if (it.type === 'mock') { var m = S.mock[it.id]; return m && m.runs && m.runs.length ? m.runs[m.runs.length - 1].pct : 0; }
    if (it.type === 'deck') { var n = 0; it.cards.forEach(function (c, i) { var s = S.cards[it.id + ':' + i]; if (s) n += Math.min(s.box, 3); }); return Math.round(100 * n / (3 * it.cards.length)); }
    return 0;
  }
  // Прогресс урока: прочитанные разделы (60%), практика (20%), «Проверь себя» (20%)
  function lessonParts(it) {
    var l = S.lessons[it.id] || {}, rd = S.read[it.id] || {}, secs = (it.sections || []).length, tk = it.tasks || [], ch = it.checks || [];
    var r = 0; for (var i = 0; i < secs; i++) if (rd[i]) r++;
    var td = tk.filter(function (x, i) { return l.tk && l.tk[i] && l.tk[i].done; }).length;
    var co = ch.filter(function (x, i) { return l.open && l.open[i]; }).length;
    var parts = [[r, secs, 60], [td, tk.length, 20], [co, ch.length, 20]].filter(function (x) { return x[1] > 0; });
    var wsum = parts.reduce(function (a, x) { return a + x[2]; }, 0) || 1;
    var pct = Math.round(parts.reduce(function (a, x) { return a + x[2] * x[0] / x[1]; }, 0) / wsum * 100);
    return { read: r, secs: secs, tdone: td, tasks: tk.length, copen: co, checks: ch.length, pct: pct, done: !!l.done };
  }
  function blockPct(its) { if (!its.length) return 0; return Math.round(its.reduce(function (a, i) { return a + itemPct(i); }, 0) / its.length); }
  var DAY = 864e5, REV_STEPS = [1, 3, 7, 14, 30, 60];
  function revSchedule(id, now) { var r = S.rev[id]; if (!r) { S.rev[id] = { n: 0, next: now + DAY, last: now }; save(); } }
  function revDue() { var now = Date.now(); return Object.keys(S.rev).filter(function (id) { return byId(id) && S.rev[id].next <= now; }); }
  function fmtDays(ms) { var d = Math.round(ms / DAY); if (d <= 0) return 'сегодня'; if (d === 1) return 'завтра'; return 'через ' + d + ' дн.'; }
  function memoBox(it, open) {
    var m = it.memo || []; if (!m.length) return '';
    return '<details class="memo"' + (open ? ' open' : '') + '><summary>📌 Памятка: главное из урока за 2 минуты</summary>' +
      '<div class="row memo-bar"><button class="btn sec" data-recall>🧠 Вспомни</button><span class="muted small memo-score"></span></div><ol>' + m.map(function (x) {
      return '<li><b>' + esc(x.t) + '.</b> <span class="mp">' + inline(x.p) + '</span>' + (x.k && x.k.length ? '<div class="small muted">Термины: ' + x.k.map(esc).join(' · ') + '</div>' : '') +
        '<div class="row mr"><button class="btn sec" data-show>Сказал(а) вслух — проверить</button><button class="btn sec" data-mark="1">Помню</button><button class="btn sec" data-mark="0">Не помню</button></div></li>';
    }).join('') + '</ol></details>';
  }
  // Режим «Вспомни»: текст пункта скрыт, видны тема и термины; после открытия — самопроверка
  function recallScore(box) {
    var all = box.querySelectorAll('li').length, ok = box.querySelectorAll('li.ok').length, no = box.querySelectorAll('li.no').length;
    box.querySelector('.memo-score').textContent = !box.classList.contains('recall') ? '' :
      'Раскройте каждую тему своими словами, потом проверьте себя. Помню: ' + ok + ' из ' + all + (no ? ', повторить: ' + no : '');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-recall],[data-show],[data-mark]'); if (!b) return;
    var box = b.closest('.memo'), li = b.closest('li');
    if (b.hasAttribute('data-recall')) {
      var on = box.classList.toggle('recall'); b.textContent = on ? 'Показать памятку целиком' : '🧠 Вспомни';
      box.querySelectorAll('li').forEach(function (x) { x.classList.remove('shown', 'ok', 'no'); });
    } else if (b.hasAttribute('data-show')) li.classList.add('shown');
    else { li.classList.remove('ok', 'no'); li.classList.add(b.dataset.mark === '1' ? 'ok' : 'no'); }
    recallScore(box);
  });
  function resumeLink(id) {
    var it = byId(id); if (!it) return null; var p = S.pos[id] || {};
    if (it.type === 'lesson') { var sec = (it.sections || [])[p.sec]; return { href: '#/lesson/' + id + (p.sec ? '?sec=' + p.sec : ''), where: sec ? 'раздел ' + (p.sec + 1) + ' из ' + it.sections.length + ': «' + sec.title + '»' : 'начало урока' }; }
    if (it.type === 'case') { var st = it.stages[p.stage]; return { href: '#/case/' + id + (p.stage != null ? '/' + p.stage : ''), where: st ? 'этап ' + (p.stage + 1) + ' из ' + it.stages.length + ': «' + st.title + '»' : 'начало кейса' }; }
    return { href: '#/' + it.type + '/' + id, where: '' };
  }
  function itemCard(it) {
    var meta = [];
    if (it.type === 'case') meta.push(it.stages.length + ' этапов');
    if (it.type === 'lesson') meta.push((it.sections || []).length + ' разделов · ' + (it.checks || []).length + ' вопр. на проверку');
    if (it.type === 'quiz') meta.push(it.questions.length + ' вопр.');
    if (it.type === 'deck') meta.push(it.cards.length + ' карт.');
    if (it.type === 'mock') meta.push(it.minutes + ' мин');
    if (it.time) meta.push('~' + it.time + ' мин');
    var pct = itemPct(it);
    return '<div class="card link" data-go="#/' + it.type + '/' + it.id + '">' +
      '<div class="blockbar" style="background:var(--b-' + it.block + ')"></div>' +
      '<div class="tags"><span class="tag t-' + it.type + '">' + TYPES[it.type] + '</span>' +
      (it.domain && it.domain !== 'general' ? '<span class="tag">' + DOMAINS[it.domain] + '</span>' : '') +
      (it.level ? '<span class="tag">' + esc(it.level) + '</span>' : '') +
      (itemDone(it) ? '<span class="tag done">✓ пройдено</span>' : '') + '</div>' +
      '<h3>' + esc(it.title) + '</h3><div class="muted small">' + esc(it.summary || '') + '</div>' +
      '<div class="muted small" style="margin-top:6px">' + meta.join(' · ') + '</div>' +
      '<div class="progress"><i style="width:' + pct + '%"></i></div><div class="small muted pct">' + pct + '%</div></div>';
  }
  function bindGo() { document.querySelectorAll('[data-go]').forEach(function (e) { e.onclick = function () { location.hash = e.dataset.go; }; }); }

  // ---------- views ----------
  function viewHome() {
    var total = A.items.filter(matches), done = total.filter(itemDone).length;
    var html = '<h1>Тренажёр к собеседованиям: Senior / Lead SA и Solution Architect</h1>' +
      '<p class="muted">Всё многоступенчатое: базовая задача → ваш ответ → эталон и рубрика → усложнение от интервьюера → следующий этап. ' +
      'Прогресс хранится в этом браузере. Пройдено: <b>' + done + '</b> из ' + total.length + '.</p>' + filterChips();
    var rec = S.recent.map(byId).filter(Boolean);
    var lastOpen = rec.filter(function (i) { return !itemDone(i); })[0] || rec[0];
    if (lastOpen) {
      var rl = resumeLink(lastOpen.id), lp = itemPct(lastOpen);
      html += '<div class="panel resume"><div class="label">Где вы остановились</div><h3 style="margin:4px 0">' + esc(lastOpen.title) + '</h3>' +
        '<div class="muted small">' + TYPES[lastOpen.type] + (rl.where ? ' · ' + esc(rl.where) : '') + ' · выполнено ' + lp + '%</div>' +
        '<div class="progress"><i style="width:' + lp + '%"></i></div><div class="row" style="margin-top:10px"><a class="btn" href="' + rl.href + '">Продолжить с этого места →</a></div></div>';
    }
    var due = revDue();
    if (due.length) html += '<div class="panel remind"><b>🔔 Пора повторить: ' + due.length + ' ' + (due.length === 1 ? 'урок' : 'урока(ов)') + '.</b> Памятки по пройденному займут несколько минут. <a class="btn sec" href="#/review">Открыть повторение</a></div>';
    if (rec.length > 1) html += '<h2>Недавние</h2><div class="grid">' + rec.slice(0, 3).map(itemCard).join('') + '</div>';
    html += '<h2>Блоки</h2><div class="grid">';
    BLOCKS.forEach(function (b) {
      var its = A.items.filter(function (i) { return i.block === b.id && matches(i); });
      if (!its.length) return;
      var d = its.filter(itemDone).length, cnt = {};
      its.forEach(function (i) { cnt[i.type] = (cnt[i.type] || 0) + 1; });
      html += '<div class="card link" data-go="#/block/' + b.id + '"><div class="blockbar" style="background:var(--b-' + b.id + ')"></div>' +
        '<h3>' + b.icon + ' ' + b.name + '</h3><div class="muted small">' + b.desc + '</div><div class="tags">' +
        TYPE_ORDER.filter(function (t) { return cnt[t]; }).map(function (t) { return '<span class="tag t-' + t + '">' + TYPES[t] + ': ' + cnt[t] + '</span>'; }).join('') +
        '</div><div class="progress"><i style="width:' + blockPct(its) + '%"></i></div><div class="small muted pct">' + blockPct(its) + '% · пройдено ' + d + ' из ' + its.length + '</div></div>';
    });
    html += '</div><h2>Как готовиться</h2><div class="panel">' + md(
      '1. **Кейсы**: отвечайте письменно или вслух с таймером, только потом открывайте эталон. Отмечайте пункты рубрики честно.\n' +
      '2. **Усложнения**: каждый следующий этап меняет условия так, как это делает интервьюер. Не перечитывайте эталон прошлого этапа, держите решение в голове.\n' +
      '3. **Мок-интервью**: таймер на вопрос, затем доп. вопросы по одному. Тренируйте ответ по структуре: контекст → решение → trade-offs → риски.\n' +
      '4. **Карточки**: интервальное повторение по системе Лейтнера (5 коробок). Возвращайтесь каждый день на 10 минут.\n' +
      '5. **Квизы**: после ответа открывайте каверзный доп. вопрос. Он проверяет понимание, а не память.\n\n' +
      'Рекомендуемый порядок для Senior SA: Системный анализ → AI для аналитика → Архитектура. Для Lead SA добавьте блок Lead. Для Solution Architect: Архитектура → AI для архитектора → Системный анализ (интеграции и NFR).') + '</div>';
    h(html); bindChips(); bindGo();
  }

  function viewBlock(id) {
    var b = block(id);
    var its = A.items.filter(function (i) { return i.block === id && matches(i); });
    var bp = blockPct(its), bd = its.filter(itemDone).length;
    var html = '<p><a href="#/">← Все блоки</a></p><h1>' + b.icon + ' ' + b.name + '</h1><p class="muted">' + (b.desc || '') + '</p>' +
      '<div class="panel"><div class="row"><b>Прогресс блока: ' + bp + '%</b><span class="muted small">пройдено ' + bd + ' из ' + its.length + ' материалов</span></div><div class="progress big"><i style="width:' + bp + '%"></i></div></div>' + filterChips();
    TYPE_ORDER.forEach(function (t) {
      var x = its.filter(function (i) { return i.type === t; });
      if (!x.length) return;
      html += '<h2>' + ({ lesson: 'Уроки (теория + проверь себя)', case: 'Кейсы', quiz: 'Квизы', deck: 'Карточки', mock: 'Мок-интервью' })[t] + ' (' + x.length + ')</h2><div class="grid">' + x.map(itemCard).join('') + '</div>';
    });
    if (!its.length) html += '<p class="muted">Нет материалов под выбранные фильтры.</p>';
    h(html); bindChips(); bindGo();
  }

  function sourcesBox(keys) {
    if (!keys || !keys.length) return '';
    return '<details><summary>Источники</summary><ul>' + keys.map(function (k) {
      var s = A.sources[k];
      if (!s) return '<li>' + esc(k) + '</li>';
      return '<li>' + (s.url ? '<a href="' + s.url + '" target="_blank" rel="noopener">' + esc(s.title) + '</a>' : esc(s.title)) +
        (s.author ? ' — ' + esc(s.author) : '') + (s.year ? ' (' + s.year + ')' : (s.url ? ' (живой документ, смотрите текущую версию)' : '')) + (s.note ? ' <span class="muted small">' + esc(s.note) + '</span>' : '') + '</li>';
    }).join('') + '</ul></details>';
  }
  function anglesBox(a) {
    if (!a) return '';
    var rows = [['why', '💡 Почему так'], ['ask', '🎤 Как спросят на собеседовании'], ['mistake', '⚠️ Типичная ошибка кандидата']];
    return '<div class="angles">' + rows.filter(function (r) { return a[r[0]]; }).map(function (r) {
      return '<div class="ang ang-' + r[0] + '"><div class="ang-h">' + r[1] + '</div>' + md(a[r[0]]) + '</div>';
    }).join('') + '</div>';
  }
  // В шпаргалке виден только конспект, разбор и примеры свёрнуты
  function sectionMore(it, x) {
    var more = (x.theory ? md(x.theory) : '') + anglesBox(x.angles) + examplesBox(x.examples, it.block !== 'me');
    return it.cheatsheet && more ? '<details class="more"><summary>Подробнее: разбор и примеры</summary>' + more + '</details>' : more;
  }
  function examplesBox(list, illu) {
    if (!list || !list.length) return '';
    return '<div class="examples"><div class="label">' + (illu ? 'Примеры из разных отраслей · иллюстрации, цифры условные' : 'Примеры из разных отраслей') + '</div>' + list.map(function (e) {
      return '<div class="ex"><span class="tag ind">' + esc(e.industry || '') + '</span>' + md(e.text) + '</div>';
    }).join('') + '</div>';
  }
  function diagramsBox(list, open) {
    if (!list || !list.length) return '';
    return list.map(function (f) {
      var d = A.diagrams.filter(function (x) { return x.file === f; })[0] || { file: f, title: f };
      return '<details class="diagram"' + (open ? ' open' : '') + '><summary>Схема: ' + esc(d.title) + '</summary>' +
        '<a href="diagrams/' + f + '.svg" target="_blank"><img loading="lazy" src="diagrams/' + f + '.svg" alt="' + esc(d.title) + '"></a>' +
        '<div class="small muted">Исходник для draw.io: <a href="diagrams/' + f + '.drawio" download>' + f + '.drawio</a></div></details>';
    }).join('');
  }

  // ----- case runner -----
  // ----- interactive tasks (auto-checked offline: the key lives in the data) -----
  // Types: choice | order | match | classify | assemble | fix
  function seeded(seed) { var h = 2166136261; for (var i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); } return function () { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
  function shuffled(arr, seed) { var r = seeded(seed), a = arr.map(function (x, i) { return i; }); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } if (a.length > 1 && a.every(function (x, i) { return x === i; })) a.push(a.shift()); return a; }
  var TASK_NAMES = { choice: 'Выбор ответа', order: 'Расставьте по порядку', match: 'Сопоставьте', classify: 'Разложите по группам', assemble: 'Соберите схему из блоков', fix: 'Найдите ошибки' };
  function taskInit(tk, seed) {
    if (tk.type === 'choice') return { sel: [] };
    if (tk.type === 'order') return { order: shuffled(tk.items, seed) };
    if (tk.type === 'match') return { pick: {} };
    if (tk.type === 'classify') return { pick: {} };
    if (tk.type === 'assemble') return { place: {}, held: null };
    if (tk.type === 'fix') return { sel: [] };
    return {};
  }
  function clamp01(x) { return Math.max(0, Math.min(1, x)); }
  function taskScore(tk, ts) {
    if (tk.type === 'choice') {
      var ok = tk.options.map(function (o, i) { return o.ok ? i : -1; }).filter(function (i) { return i >= 0; });
      var good = ts.sel.filter(function (i) { return tk.options[i].ok; }).length, bad = ts.sel.length - good;
      return ok.length === 1 ? (good === 1 && bad === 0 ? 1 : 0) : clamp01((good - bad) / ok.length);
    }
    if (tk.type === 'order') return ts.order.filter(function (x, i) { return x === i; }).length / tk.items.length;
    if (tk.type === 'match') return tk.pairs.filter(function (p, i) { return ts.pick[i] === p[1]; }).length / tk.pairs.length;
    if (tk.type === 'classify') return tk.items.filter(function (x, i) { return ts.pick[i] === x.b; }).length / tk.items.length;
    if (tk.type === 'assemble') return tk.slots.filter(function (s) { return (s.ok || []).indexOf(ts.place[s.id]) >= 0; }).length / tk.slots.length;
    if (tk.type === 'fix') {
      var nb = tk.lines.filter(function (l) { return l.bad; }).length;
      var tp = ts.sel.filter(function (i) { return tk.lines[i].bad; }).length, fp = ts.sel.length - tp;
      return nb ? clamp01((tp - 0.5 * fp) / nb) : (fp ? 0 : 1);
    }
    return 0;
  }
  function taskHTML(tk, ts, done, seed) {
    var h = '<div class="task" data-tt="' + tk.type + '"><div class="label">🧩 ' + (TASK_NAMES[tk.type] || 'Задание') + '</div>' + (tk.q ? md(tk.q) : '');
    if (tk.type === 'choice') {
      var multi = tk.options.filter(function (o) { return o.ok; }).length > 1;
      if (multi) h += '<div class="small muted">Несколько верных ответов.</div>';
      shuffled(tk.options, seed).forEach(function (i) {
        var o = tk.options[i], on = ts.sel.indexOf(i) >= 0, cls = 'opt';
        if (done) cls += o.ok ? ' right' : (on ? ' wrong' : ' dim');
        else if (on) cls += ' on';
        h += '<button class="' + cls + '" data-to="' + i + '"' + (done ? ' disabled' : '') + '>' + (multi ? (on ? '☑ ' : '☐ ') : '') + inline(o.t) + (done && o.why && (on || o.ok) ? '<div class="small" style="margin-top:4px">' + inline(o.why) + '</div>' : '') + '</button>';
      });
    }
    if (tk.type === 'order') {
      h += '<ol class="tord">' + ts.order.map(function (x, pos) {
        var cls = done ? (x === pos ? 'ok' : 'bad') : '';
        return '<li class="' + cls + '"><span>' + inline(tk.items[x]) + (done && x !== pos ? ' <span class="small muted">(должно быть №' + (x + 1) + ')</span>' : '') + '</span>' +
          (done ? '' : '<span class="tbtns"><button class="btn sec" data-up="' + pos + '"' + (pos === 0 ? ' disabled' : '') + '>↑</button><button class="btn sec" data-dn="' + pos + '"' + (pos === ts.order.length - 1 ? ' disabled' : '') + '>↓</button></span>') + '</li>';
      }).join('') + '</ol>';
    }
    if (tk.type === 'match') {
      var rights = tk.pairs.map(function (p) { return p[1]; }).concat(tk.extra || []);
      var ord = shuffled(rights, seed + 'r');
      h += '<div class="tmatch">' + tk.pairs.map(function (p, i) {
        var v = ts.pick[i], ok = v === p[1];
        return '<div class="trow' + (done ? (ok ? ' ok' : ' bad') : '') + '"><div>' + inline(p[0]) + '</div><div><select data-tm="' + i + '"' + (done ? ' disabled' : '') + '><option value="">— выберите —</option>' +
          ord.map(function (j) { return '<option' + (v === rights[j] ? ' selected' : '') + '>' + esc(rights[j]) + '</option>'; }).join('') + '</select>' +
          (done && !ok ? '<div class="small">Верно: ' + inline(p[1]) + '</div>' : '') + '</div></div>';
      }).join('') + '</div>';
    }
    if (tk.type === 'classify') {
      h += '<div class="tmatch">' + shuffled(tk.items, seed).map(function (i) {
        var x = tk.items[i], v = ts.pick[i], ok = v === x.b;
        return '<div class="trow' + (done ? (ok ? ' ok' : ' bad') : '') + '"><div>' + inline(x.t) + (done && x.why ? '<div class="small muted">' + inline(x.why) + '</div>' : '') + '</div><div class="seg">' +
          tk.buckets.map(function (b, bi) { var c = v === bi ? ' on' : ''; if (done && bi === x.b) c += ' right'; return '<button class="chip' + c + '" data-tc="' + i + ':' + bi + '"' + (done ? ' disabled' : '') + '>' + esc(b) + '</button>'; }).join('') + '</div></div>';
      }).join('') + '</div>';
    }
    if (tk.type === 'assemble') {
      var used = {}; for (var k in ts.place) if (ts.place[k]) used[ts.place[k]] = 1;
      var slotById = {}; tk.slots.forEach(function (s) { slotById[s.id] = s; });
      var rows = tk.layout || tk.slots.map(function (s) { return [s.id]; });
      h += '<div class="small muted">Нажмите на блок в палитре, затем на пустую ячейку схемы. Нажатие на заполненную ячейку возвращает блок в палитру. В палитре есть лишние блоки.</div>';
      if (!done) h += '<div class="palette">' + shuffled(tk.blocks, seed).map(function (i) { var b = tk.blocks[i]; return '<button class="blk' + (used[b] ? ' used' : '') + (ts.held === b ? ' held' : '') + '" data-tb="' + esc(b) + '"' + (used[b] ? ' disabled' : '') + '>' + esc(b) + '</button>'; }).join('') + '</div>';
      h += '<div class="board">' + rows.map(function (r) {
        return '<div class="brow">' + r.map(function (cell) {
          if (cell === '->' || cell === '<->' || cell === '↓') return '<span class="arr">' + (cell === '<->' ? '⇄' : cell === '↓' ? '↓' : '→') + '</span>';
          if (cell.charAt(0) === '=') return '<div class="slot fixed">' + esc(cell.slice(1)) + '</div>';
          var s = slotById[cell]; if (!s) return '';
          var v = ts.place[s.id], ok = (s.ok || []).indexOf(v) >= 0;
          return '<button class="slot' + (v ? ' filled' : '') + (done ? (ok ? ' ok' : ' bad') : '') + '" data-ts="' + s.id + '"' + (done ? ' disabled' : '') + '><span class="small muted">' + esc(s.label) + '</span><b>' + esc(v || '…') + '</b>' +
            (done && !ok ? '<span class="small">Верно: ' + esc(s.ok.join(' / ')) + '</span>' : '') + '</button>';
        }).join('') + '</div>';
      }).join('') + '</div>';
      if (done && tk.distractors) h += '<div class="small muted">Лишние блоки: ' + inline(tk.distractors) + '</div>';
    }
    if (tk.type === 'fix') {
      h += '<div class="small muted">Нажмите на строки, в которых есть ошибка. Лишние отметки снижают балл.</div><div class="fixlines">' + tk.lines.map(function (l, i) {
        var on = ts.sel.indexOf(i) >= 0, cls = 'fl';
        if (done) cls += l.bad ? (on ? ' ok' : ' miss') : (on ? ' bad' : ''); else if (on) cls += ' on';
        return '<button class="' + cls + '" data-tf="' + i + '"' + (done ? ' disabled' : '') + '><code>' + esc(l.t) + '</code>' + (done && l.bad ? '<div class="small">' + (on ? '✓ ' : '⚠ пропущено: ') + inline(l.why || '') + '</div>' : '') + (done && !l.bad && on ? '<div class="small">Здесь ошибки нет' + (l.why ? ': ' + inline(l.why) : '') + '</div>' : '') + '</button>';
      }).join('') + '</div>';
    }
    if (done) { var sc = Math.round(100 * taskScore(tk, ts)); h += '<div class="tres ' + (sc >= 80 ? 'ok' : sc >= 50 ? 'mid' : 'bad') + '">Результат: ' + sc + '%</div>' + (tk.explain ? '<div class="fu">' + md(tk.explain) + '</div>' : ''); }
    else h += '<div class="row" style="margin-top:10px"><button class="btn" data-tcheck="1">Проверить</button></div>';
    return h + '</div>';
  }
  function taskBind(root, tk, ts, rerender, onCheck) {
    function q(sel) { return root.querySelectorAll(sel); }
    q('[data-to]').forEach(function (b) { b.onclick = function () { var i = +b.dataset.to, multi = tk.options.filter(function (o) { return o.ok; }).length > 1, p = ts.sel.indexOf(i); if (multi) { if (p >= 0) ts.sel.splice(p, 1); else ts.sel.push(i); } else ts.sel = [i]; rerender(); }; });
    q('[data-up]').forEach(function (b) { b.onclick = function () { var p = +b.dataset.up, o = ts.order, t = o[p - 1]; o[p - 1] = o[p]; o[p] = t; rerender(); }; });
    q('[data-dn]').forEach(function (b) { b.onclick = function () { var p = +b.dataset.dn, o = ts.order, t = o[p + 1]; o[p + 1] = o[p]; o[p] = t; rerender(); }; });
    q('[data-tm]').forEach(function (s) { s.onchange = function () { ts.pick[s.dataset.tm] = s.value; rerender(); }; });
    q('[data-tc]').forEach(function (b) { b.onclick = function () { var a = b.dataset.tc.split(':'); ts.pick[a[0]] = +a[1]; rerender(); }; });
    q('[data-tb]').forEach(function (b) { b.onclick = function () { ts.held = ts.held === b.dataset.tb ? null : b.dataset.tb; rerender(); }; });
    q('[data-ts]').forEach(function (b) { b.onclick = function () { var id = b.dataset.ts; if (ts.place[id]) { ts.place[id] = null; } else if (ts.held) { ts.place[id] = ts.held; ts.held = null; } else toast('Сначала выберите блок в палитре'); rerender(); }; });
    q('[data-tf]').forEach(function (b) { b.onclick = function () { var i = +b.dataset.tf, p = ts.sel.indexOf(i); if (p >= 0) ts.sel.splice(p, 1); else ts.sel.push(i); rerender(); }; });
    q('[data-tcheck]').forEach(function (b) { b.onclick = function () {
      var empty = (tk.type === 'choice' || tk.type === 'fix') ? !ts.sel.length : tk.type === 'assemble' ? !Object.keys(ts.place).some(function (k) { return ts.place[k]; }) : (tk.type === 'match' || tk.type === 'classify') ? !Object.keys(ts.pick).length : false;
      if (empty && !confirm('Вы ничего не выбрали. Проверить всё равно?')) return;
      ts.done = 1; ts.score = taskScore(tk, ts); onCheck(); }; });
  }

  function viewCase(id, stageParam) {
    var it = byId(id); if (!it) return notFound();
    touch(id);
    var st = S.cases[id] = S.cases[id] || { answers: {}, revealed: {}, scores: {}, fu: {} };
    var max = 0; for (var k in st.revealed) max = Math.max(max, +k + 1);
    var cur = stageParam != null ? +stageParam : (st.done ? it.stages.length : Math.min(max, it.stages.length - 1));
    if (cur > max) cur = max; // нельзя перепрыгнуть
    if (cur < it.stages.length) { S.pos[id] = { stage: cur, t: Date.now() }; save(); }
    var steps = it.stages.map(function (s, i) {
      var cls = 'step' + (i === cur ? ' on' : '') + (st.revealed[i] ? ' ok' : '') + (i > max ? ' locked' : '');
      return '<button class="' + cls + '" data-stage="' + i + '"' + (i > max ? ' disabled' : '') + '><span class="n">' + (i + 1) + '</span><span>' + esc(s.title) + '</span></button>';
    }).join('') + '<button class="step' + (cur === it.stages.length ? ' on' : '') + (st.done ? ' ok' : ' locked') + '" data-stage="' + it.stages.length + '"' + (st.done ? '' : ' disabled') + '><span class="n">★</span><span>Итог</span></button>';
    var body = '';
    if (cur === it.stages.length) body = caseSummary(it, st);
    else {
      var s = it.stages[cur], rev = !!st.revealed[cur];
      body += '<details' + (cur === 0 ? ' open' : '') + '><summary>Контекст кейса</summary>' + md(it.context) + diagramsBox(it.contextDiagrams) + '</details>';
      body += '<div class="panel' + (cur > 0 ? ' twist' : '') + '"><div class="label' + (cur > 0 ? ' twist' : '') + '">' + (cur > 0 ? 'Этап ' + (cur + 1) + ' · Усложнение' : 'Этап 1 · Базовая задача') + '</div><h3 style="margin-top:0">' + esc(s.title) + '</h3>' + md(s.prompt) + '</div>';
      if (s.hints && s.hints.length) body += '<details><summary>Подсказки (если застряли)</summary><ul>' + s.hints.map(function (x) { return '<li>' + inline(x) + '</li>'; }).join('') + '</ul></details>';
      if (s.task) {
        st.tk = st.tk || {};
        var ts = st.tk[cur] = st.tk[cur] || taskInit(s.task, id + ':' + cur);
        body += '<div id="taskbox">' + taskHTML(s.task, ts, !!ts.done, id + ':' + cur) + '</div>';
        body += '<details' + (st.answers[cur] ? ' open' : '') + '><summary>Объясните своими словами (необязательно, как на интервью)</summary><textarea id="ans" placeholder="Почему именно так? Какие альтернативы и риски?">' + esc(st.answers[cur] || '') + '</textarea><span class="muted small" id="saved"></span></details>';
      } else {
        body += '<div class="label">Ваш ответ (сохраняется автоматически)</div><textarea id="ans" placeholder="Структура: допущения → решение → альтернативы и trade-offs → риски → что спросить у заказчика">' + esc(st.answers[cur] || '') + '</textarea>';
        body += '<div class="row" style="margin:10px 0 16px"><button class="btn" id="reveal">' + (rev ? 'Эталон открыт' : 'Сравнить с эталоном') + '</button><span class="muted small" id="saved"></span></div>';
      }
      if (rev) {
        body += '<div class="panel answer"><div class="label ok">Эталонный ответ</div>' + md(s.answer) + diagramsBox(s.diagrams) + '</div>';
        if (s.rubric && s.rubric.length) {
          var sc = st.scores[cur] || [];
          body += '<div class="panel"><div class="label">' + (s.task ? 'Что ещё интервьюер ждёт услышать устно (отметьте, что сказали бы)' : 'Рубрика: отметьте, что было в вашем ответе') + '</div><div class="rubric">' +
            s.rubric.map(function (r, i) { return '<label><input type="checkbox" data-r="' + i + '"' + (sc[i] ? ' checked' : '') + '><span>' + inline(r) + '</span></label>'; }).join('') +
            '</div><div class="small muted" style="margin-top:8px" id="rsc"></div></div>';
        }
        if (s.traps && s.traps.length) body += '<div class="panel"><div class="label bad">Типичные ошибки и ловушки</div>' + s.traps.map(function (t) { return '<div class="trap">' + inline(t) + '</div>'; }).join('') + '</div>';
        if (s.followups && s.followups.length) {
          body += '<div class="panel"><div class="label twist">Каверзные доп. вопросы интервьюера</div>' + s.followups.map(function (f, i) {
            var key = cur + ':' + i, open = st.fu[key];
            return '<div class="fu"><div class="q">❓ ' + inline(f.q) + '</div>' + (open ? md(f.a) : '<button class="btn sec" style="margin-top:6px" data-fu="' + key + '">Сначала ответьте сами, потом откройте</button>') + '</div>';
          }).join('') + '</div>';
        }
        body += '<div class="row between"><span></span><button class="btn" id="next">' + (cur + 1 < it.stages.length ? 'Следующий этап: ' + esc(it.stages[cur + 1].title) + ' →' : 'Завершить кейс ★') + '</button></div>';
      }
    }
    h('<p><a href="#/block/' + it.block + '">← ' + block(it.block).name + '</a></p><h1>' + esc(it.title) + '</h1>' +
      '<div class="tags"><span class="tag t-case">Кейс</span>' + (it.domain ? '<span class="tag">' + DOMAINS[it.domain] + '</span>' : '') +
      (it.roles || []).map(function (r) { return '<span class="tag">' + ROLES[r] + '</span>'; }).join('') + (it.time ? '<span class="tag">~' + it.time + ' мин</span>' : '') + '</div>' +
      '<div class="layout"><div class="stepper">' + steps + '</div><div>' + body + '</div></div>');
    document.querySelectorAll('[data-stage]').forEach(function (b) { b.onclick = function () { if (!b.disabled) location.hash = '#/case/' + id + '/' + b.dataset.stage; }; });
    var ta = $('#ans'), t;
    if (ta) ta.oninput = function () { st.answers[cur] = ta.value; clearTimeout(t); t = setTimeout(function () { save(); var sv = $('#saved'); if (sv) sv.textContent = 'Сохранено'; }, 400); };
    var tb = $('#taskbox');
    if (tb) { var sT = it.stages[cur]; taskBind(tb, sT.task, st.tk[cur], function () { save(); var y = window.scrollY; viewCase(id, cur); window.scrollTo(0, y); }, function () { st.revealed[cur] = 1; save(); var y = window.scrollY; viewCase(id, cur); window.scrollTo(0, y); }); }
    var rv = $('#reveal');
    if (rv) rv.onclick = function () {
      if (st.revealed[cur]) return;
      clearTimeout(t); st.answers[cur] = ta.value;
      if (!(st.answers[cur] || '').trim() && !confirm('Вы ничего не написали. Открыть эталон без попытки? (Лучше набросать хотя бы тезисы.)')) return;
      st.revealed[cur] = 1; save(); viewCase(id, cur);
    };
    function rscore() {
      var s = it.stages[cur]; if (!s || !s.rubric) return;
      var sc = st.scores[cur] || [], n = sc.filter(Boolean).length, el = $('#rsc');
      if (el) el.textContent = 'Покрыто ' + n + ' из ' + s.rubric.length + ' (' + Math.round(100 * n / s.rubric.length) + '%)';
    }
    document.querySelectorAll('[data-r]').forEach(function (c) { c.onchange = function () { var sc = st.scores[cur] = st.scores[cur] || []; sc[+c.dataset.r] = c.checked ? 1 : 0; save(); rscore(); }; });
    rscore();
    document.querySelectorAll('[data-fu]').forEach(function (b) { b.onclick = function () { st.fu[b.dataset.fu] = 1; save(); var y = window.scrollY; viewCase(id, cur); window.scrollTo(0, y); }; });
    var nx = $('#next');
    if (nx) nx.onclick = function () { if (cur + 1 >= it.stages.length) st.done = 1; save(); location.hash = '#/case/' + id + '/' + (cur + 1); };
  }
  function caseSummary(it, st) {
    var sum = 0, cnt = 0;
    var rows = it.stages.map(function (s, i) {
      var p, cell;
      var tk = st.tk && st.tk[i];
      if (s.task && tk && tk.done) { p = tk.score; cell = 'задание: ' + Math.round(100 * p) + '%'; }
      else { var n = (s.rubric || []).length, g = (st.scores[i] || []).filter(Boolean).length; p = n ? g / n : 0; cell = 'рубрика: ' + g + ' / ' + n; }
      sum += p; cnt++;
      return '<tr><td>' + (i + 1) + '. ' + esc(s.title) + '</td><td>' + cell + '</td></tr>';
    }).join('');
    var pct = cnt ? Math.round(100 * sum / cnt) : 0;
    st.pct = pct; save();
    var verdict = pct >= 75 ? 'Уровень уверенного кандидата. Переходите к следующему кейсу или к мок-интервью.' :
      pct >= 50 ? 'Хорошая база, но интервьюер найдёт пробелы. Перечитайте эталоны этапов с низким баллом и пройдите кейс заново через 2–3 дня.' :
        'Пока рано. Изучите источники ниже, затем пройдите кейс заново.';
    return '<div class="panel"><div class="label ok">Итог кейса</div><div class="score">' + pct + '%</div><p>' + verdict + '</p>' +
      '<div class="md"><table><tr><th>Этап</th><th>Результат</th></tr>' + rows + '</table></div>' +
      (it.takeaways ? '<h3>Ключевые выводы</h3>' + md(it.takeaways) : '') + diagramsBox(it.diagrams) + sourcesBox(it.sources) +
      '<div class="row" style="margin-top:12px"><button class="btn sec" id="restart">Пройти заново (ответы сотрутся)</button><a class="btn ghost" href="#/block/' + it.block + '">К блоку</a></div></div>';
  }

  // ----- lesson -----
  function viewLesson(id) {
    var it = byId(id); if (!it) return notFound();
    touch(id);
    var st = S.lessons[id] = S.lessons[id] || { open: {}, fu: {}, ans: {} };
    var secs = it.sections || [], checks = it.checks || [], ltasks = it.tasks || [];
    var rd = S.read[id] = S.read[id] || {}, lp = lessonParts(it), pos = S.pos[id] || {};
    var html = '<p><a href="#/block/' + it.block + '">← ' + block(it.block).name + '</a></p><h1>' + esc(it.title) + '</h1>' +
      '<div class="tags"><span class="tag t-lesson">Урок</span>' + (it.time ? '<span class="tag">~' + it.time + ' мин</span>' : '') + (it.level ? '<span class="tag">' + esc(it.level) + '</span>' : '') + (it.cheatsheet ? '<span class="tag">Шпаргалка</span>' : '') + (it.asof ? '<span class="tag">актуально на ' + esc(it.asof.date) + '</span>' : '') + '</div>' +
      (it.asof && it.asof.watch ? '<p class="muted small">⏳ Быстро меняется: ' + esc(it.asof.watch) + '. Перепроверьте перед собеседованием.</p>' : '') +
      (it.summary ? '<p class="muted">' + esc(it.summary) + '</p>' : '');
    html += '<div class="lbar" id="lbar"><div class="row"><b id="lpct">' + lp.pct + '%</b><span class="muted small" id="lmeta">прочитано разделов ' + lp.read + ' из ' + lp.secs + (lp.tasks ? ' · практика ' + lp.tdone + '/' + lp.tasks : '') + (lp.checks ? ' · «Проверь себя» ' + lp.copen + '/' + lp.checks : '') + '</span></div><div class="progress"><i id="lprog" style="width:' + lp.pct + '%"></i></div></div>';
    if (pos.sec > 0 && !st.done && !viewLesson.keep && !/[?&]sec=/.test(location.hash)) html += '<div class="panel resume"><b>Вы остановились на разделе ' + (pos.sec + 1) + ': «' + esc((secs[pos.sec] || {}).title || '') + '».</b> <button class="btn" id="goresume">Продолжить с этого места</button></div>';
    html += memoBox(it, st.done);
    if (secs.length > 2) html += '<div class="panel"><div class="label">Содержание</div><ol>' + secs.map(function (x, i) { return '<li><a href="javascript:void(0)" data-sec="' + i + '">' + esc(x.title) + '</a></li>'; }).join('') + (ltasks.length ? '<li><a href="javascript:void(0)" data-sec="practice">Практика</a></li>' : '') + '<li><a href="javascript:void(0)" data-sec="checks">Проверь себя</a></li></ol></div>';
    secs.forEach(function (x, i) { html += '<div class="panel lsec' + (rd[i] ? ' isread' : '') + '" id="sec-' + i + '" data-si="' + i + '"><h2 style="margin-top:0">' + (i + 1) + '. ' + esc(x.title) + (rd[i] ? ' <span class="tag done small">прочитано</span>' : '') + '</h2>' + (it.block !== 'me' && /^(Пример из практики|Иллюстрация)/.test(x.title) ? '<p class="muted small">Иллюстрация: ситуация и цифры условные.</p>' : '') + md(x.body) + sectionMore(it, x) + diagramsBox(x.diagrams, true) + '</div>'; });
    st.tk = st.tk || {};
    if (ltasks.length) {
      html += '<h2 id="sec-practice">Практика</h2><p class="muted small">Задания проверяются автоматически. Ответ хранится в курсе, проверка идёт прямо в браузере.</p>';
      ltasks.forEach(function (tk, i) { var ts = st.tk[i] = st.tk[i] || taskInit(tk, id + ':L' + i); html += '<div data-lt="' + i + '">' + taskHTML(tk, ts, !!ts.done, id + ':L' + i) + '</div>'; });
    }
    if (checks.length) {
      html += '<h2 id="sec-checks">Проверь себя</h2><p class="muted small">Сначала ответьте своими словами, потом откройте ответ. После ответа интервьюер задаст доп. вопрос.</p>';
      checks.forEach(function (c, i) {
        var open = st.open[i];
        html += '<div class="panel' + (open ? '' : '') + '"><div class="label">Вопрос ' + (i + 1) + '</div>' + md(c.q) +
          '<textarea class="lans" data-i="' + i + '" style="min-height:80px" placeholder="Ваш ответ">' + esc(st.ans[i] || '') + '</textarea>';
        if (!open) html += '<div class="row" style="margin-top:8px"><button class="btn sec" data-open="' + i + '">Показать ответ</button></div>';
        else {
          html += '<div class="fu" style="border-color:var(--ok)"><div class="label ok">Ответ</div>' + md(c.a) + '</div>';
          (c.followups || []).forEach(function (f, k) {
            var key = i + ':' + k;
            if (k > 0 && !st.fu[i + ':' + (k - 1)]) return;
            html += '<div class="fu"><div class="q">❓ Доп. вопрос: ' + inline(f.q) + '</div>' + (st.fu[key] ? md(f.a) : '<button class="btn sec" style="margin-top:6px" data-lfu="' + key + '">Подумать и открыть</button>') + '</div>';
          });
        }
        html += '</div>';
      });
    }
    var allOpen = checks.every(function (c, i) { return st.open[i]; }) && ltasks.every(function (tk, i) { return st.tk[i] && st.tk[i].done; });
    if (allOpen && !st.done) { st.done = 1; save(); }
    if (st.done) revSchedule(id, Date.now());
    html += sourcesBox(it.sources) + '<div class="row" style="margin-top:14px">' + (st.done ? '<span class="tag done">✓ урок пройден</span>' : '<span class="muted small">Урок засчитывается, когда выполнена практика и открыты все ответы «Проверь себя».</span>') +
      (it.next ? '<a class="btn" href="#/' + it.next + '">Дальше →</a>' : '') + '</div>';
    var y = window.scrollY;
    h(html);
    if (viewLesson.keep) { window.scrollTo(0, y); viewLesson.keep = false; }
    else { var mq = /[?&]sec=(\d+)/.exec(location.hash); if (mq) { var el0 = document.getElementById('sec-' + mq[1]); if (el0) el0.scrollIntoView(); } }
    if ($('#goresume')) $('#goresume').onclick = function () { var el = document.getElementById('sec-' + pos.sec); if (el) el.scrollIntoView({ behavior: 'smooth' }); this.parentNode.remove(); };
    trackLesson(it);
    document.querySelectorAll('[data-sec]').forEach(function (a) { a.onclick = function () { var el = document.getElementById('sec-' + a.dataset.sec); if (el) el.scrollIntoView({ behavior: 'smooth' }); }; });
    document.querySelectorAll('[data-lt]').forEach(function (box) { var i = +box.dataset.lt; taskBind(box, ltasks[i], st.tk[i], function () { save(); viewLesson.keep = true; viewLesson(id); }, function () { save(); viewLesson.keep = true; viewLesson(id); }); });
    document.querySelectorAll('.lans').forEach(function (t) { t.oninput = function () { st.ans[t.dataset.i] = t.value; save(); }; });
    document.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { st.open[b.dataset.open] = 1; save(); viewLesson.keep = true; viewLesson(id); }; });
    document.querySelectorAll('[data-lfu]').forEach(function (b) { b.onclick = function () { st.fu[b.dataset.lfu] = 1; save(); viewLesson.keep = true; viewLesson(id); }; });
  }

  // Отмечаем раздел прочитанным, когда его конец показался на экране; запоминаем, где остановились
  var LOBS = null, LSCROLL = null;
  function trackLesson(it) {
    var id = it.id, rd = S.read[id];
    if (LOBS) LOBS.disconnect();
    if (LSCROLL) window.removeEventListener('scroll', LSCROLL);
    var secsEl = Array.prototype.slice.call(document.querySelectorAll('.lsec'));
    function refreshBar() {
      var lp = lessonParts(it); if (!$('#lpct')) return;
      $('#lpct').textContent = lp.pct + '%'; $('#lprog').style.width = lp.pct + '%';
      $('#lmeta').textContent = 'прочитано разделов ' + lp.read + ' из ' + lp.secs + (lp.tasks ? ' · практика ' + lp.tdone + '/' + lp.tasks : '') + (lp.checks ? ' · «Проверь себя» ' + lp.copen + '/' + lp.checks : '');
    }
    var hd = $('header.top'), lb = $('#lbar'); if (hd && lb) lb.style.top = hd.offsetHeight + 'px';
    var tmr = null;
    LSCROLL = function () {
      if (location.hash.indexOf('#/lesson/' + id) !== 0) return;
      clearTimeout(tmr); tmr = setTimeout(function () {
        // раздел прочитан, когда вы долистали до его конца
        var ch = false;
        secsEl.forEach(function (sec, i) { if (!rd[i] && sec.getBoundingClientRect().bottom < window.innerHeight) { rd[i] = Date.now(); sec.classList.add('isread'); ch = true; } });
        if (ch) refreshBar();
        var cur = 0; secsEl.forEach(function (sec, i) { if (sec.getBoundingClientRect().top < window.innerHeight * 0.35) cur = i; });
        S.pos[id] = { sec: cur, t: Date.now() }; save();
      }, 400);
    };
    window.addEventListener('scroll', LSCROLL, { passive: true });
  }

  // ----- повторение: памятки по пройденному с интервалами 1-3-7-14-30-60 дней -----
  function viewReview() {
    var now = Date.now(), ids = A.items.filter(function (i) { return i.type === 'lesson'; });
    var due = [], soon = [], started = [];
    ids.forEach(function (it) {
      var r = S.rev[it.id];
      if (r) (r.next <= now ? due : soon).push(it);
      else if (itemPct(it) > 0) started.push(it);
    });
    soon.sort(function (a, b) { return S.rev[a.id].next - S.rev[b.id].next; });
    function card(it, kind) {
      var r = S.rev[it.id], p = itemPct(it);
      return '<div class="panel"><div class="row"><h3 style="margin:0">' + esc(it.title) + '</h3><span class="tag">' + block(it.block).name + '</span>' +
        (r ? '<span class="tag">повторений: ' + r.n + '</span>' : '<span class="tag">выполнено ' + p + '%</span>') + '</div>' +
        memoBox(it, kind === 'due') + '<div class="row" style="margin-top:8px">' +
        (kind === 'due' ? '<button class="btn" data-rev="' + it.id + '">Повторила ✓</button>' : '') +
        (r && kind !== 'due' ? '<span class="muted small">Следующее повторение ' + fmtDays(r.next - now) + '</span>' : '') +
        '<a class="btn sec" href="#/lesson/' + it.id + '">Открыть урок</a></div></div>';
    }
    var html = '<h1>Повторение</h1><p class="muted">Памятки по урокам, которые вы уже проходили. После завершения урока памятка возвращается через 1, 3, 7, 14, 30 и 60 дней: так материал переходит в долговременную память. Нажмите «Повторила», когда перечитаете памятку и сможете своими словами объяснить каждый пункт.</p>';
    html += '<h2>Пора повторить (' + due.length + ')</h2>' + (due.length ? due.map(function (i) { return card(i, 'due'); }).join('') : '<p class="muted">На сегодня всё повторено.</p>');
    if (started.length) html += '<h2>Начатые уроки (' + started.length + ')</h2>' + started.map(function (i) { return card(i, 'started'); }).join('');
    if (soon.length) html += '<h2>По расписанию (' + soon.length + ')</h2>' + soon.map(function (i) { return card(i, 'soon'); }).join('');
    if (!due.length && !soon.length && !started.length) html += '<p class="muted">Пока нет пройденных уроков. Памятки появятся здесь, как только вы начнёте уроки.</p>';
    h(html);
    document.querySelectorAll('[data-rev]').forEach(function (b) { b.onclick = function () {
      var r = S.rev[b.dataset.rev]; r.n = Math.min(r.n + 1, REV_STEPS.length - 1); r.last = Date.now(); r.next = Date.now() + REV_STEPS[r.n] * DAY; save(); toast('Отлично! Следующее повторение ' + fmtDays(r.next - Date.now())); viewReview(); updateBadge();
    }; });
  }
  function updateBadge() { var a = $('#revlink'); if (!a) return; var n = revDue().length; a.innerHTML = 'Повторение' + (n ? ' <span class="badge">' + n + '</span>' : ''); }

  // ----- quiz -----
  var QZ = {};
  function viewQuiz(id) {
    var it = byId(id); if (!it) return notFound();
    touch(id);
    var q = QZ[id] = QZ[id] && QZ[id].i < it.questions.length ? QZ[id] : { i: 0, right: 0, picked: null, fu: false };
    if (QZ[id].finished) q = QZ[id] = { i: 0, right: 0, picked: null, fu: false };
    renderQuiz(it, q);
  }
  function renderQuiz(it, q) {
    var Q = it.questions[q.i], answered = q.picked !== null;
    var multi = Array.isArray(Q.correct);
    var corr = multi ? Q.correct : [Q.correct];
    var html = '<p><a href="#/block/' + it.block + '">← ' + block(it.block).name + '</a></p><h1>' + esc(it.title) + '</h1>' +
      '<div class="row between"><span class="muted">Вопрос ' + (q.i + 1) + ' из ' + it.questions.length + '</span><span class="muted">Верно: ' + q.right + '</span></div>' +
      '<div class="progress"><i style="width:' + Math.round(100 * q.i / it.questions.length) + '%"></i></div>' +
      '<div class="panel" style="margin-top:14px">' + md(Q.q) + (multi ? '<div class="small muted">Несколько верных ответов. Отметьте все и нажмите «Проверить».</div>' : '') +
      Q.options.map(function (o, i) {
        var cls = 'opt';
        if (answered) { if (corr.indexOf(i) >= 0) cls += ' right'; else if (q.picked.indexOf(i) >= 0) cls += ' wrong'; }
        else if (q.sel && q.sel.indexOf(i) >= 0) cls += ' sel';
        return '<button class="' + cls + '" data-o="' + i + '"' + (answered ? ' disabled' : '') + '>' + inline(o) + '</button>';
      }).join('') + (multi && !answered ? '<button class="btn" id="check">Проверить</button>' : '') + '</div>';
    if (answered) {
      var ok = q.lastOk;
      html += '<div class="panel"><div class="label ' + (ok ? 'ok' : 'bad') + '">' + (ok ? 'Верно' : 'Неверно') + '</div>' + md(Q.explain) + (Q.source ? '<div class="small muted">Источник: ' + esc((A.sources[Q.source] || {}).title || Q.source) + '</div>' : '') + '</div>';
      if (Q.followup) html += '<div class="panel twist"><div class="label twist">Каверзный доп. вопрос</div>' + md(Q.followup.q) +
        (q.fu ? md(Q.followup.a) : '<button class="btn sec" id="fu">Подумать и открыть ответ</button>') + '</div>';
      html += '<div class="row between"><span></span><button class="btn" id="nextq">' + (q.i + 1 < it.questions.length ? 'Дальше →' : 'Результат') + '</button></div>';
    }
    h(html);
    document.querySelectorAll('[data-o]').forEach(function (b) {
      b.onclick = function () {
        var i = +b.dataset.o;
        if (multi) { q.sel = q.sel || []; var p = q.sel.indexOf(i); if (p >= 0) q.sel.splice(p, 1); else q.sel.push(i); renderQuiz(it, q); return; }
        q.picked = [i]; q.lastOk = i === Q.correct; if (q.lastOk) q.right++; renderQuiz(it, q);
      };
    });
    var ch = $('#check'); if (ch) ch.onclick = function () {
      q.picked = (q.sel || []).slice(); var a = q.picked.slice().sort().join(','), b = corr.slice().sort().join(',');
      q.lastOk = a === b; if (q.lastOk) q.right++; renderQuiz(it, q);
    };
    var fu = $('#fu'); if (fu) fu.onclick = function () { q.fu = true; var y = scrollY; renderQuiz(it, q); scrollTo(0, y); };
    var n = $('#nextq'); if (n) n.onclick = function () {
      if (q.i + 1 < it.questions.length) { q.i++; q.picked = null; q.sel = null; q.fu = false; renderQuiz(it, q); return; }
      var pct = Math.round(100 * q.right / it.questions.length);
      var rec = S.quiz[it.id] = S.quiz[it.id] || { best: 0, runs: 0 }; rec.best = Math.max(rec.best, pct); rec.last = pct; rec.runs++; save();
      q.finished = true;
      h('<p><a href="#/block/' + it.block + '">← ' + block(it.block).name + '</a></p><h1>' + esc(it.title) + '</h1><div class="panel"><div class="label ok">Результат</div><div class="score">' + pct + '%</div><p>Лучший результат: ' + rec.best + '%. Попыток: ' + rec.runs + '.</p>' + sourcesBox(it.sources) +
        '<div class="row"><a class="btn" href="#/quiz/' + it.id + '?r=' + Date.now() + '">Ещё раз</a><a class="btn ghost" href="#/block/' + it.block + '">К блоку</a></div></div>');
    };
  }

  // ----- flashcards (Leitner) -----
  var DAY = 864e5, INTERVALS = [0, 1, 2, 4, 8, 16];
  function viewDeck(id) {
    var it = byId(id); if (!it) return notFound();
    touch(id);
    var now = Date.now();
    var due = it.cards.map(function (c, i) { return i; }).filter(function (i) { var s = S.cards[id + ':' + i]; return !s || s.due <= now; });
    var all = false;
    if (!due.length) { due = it.cards.map(function (c, i) { return i; }); all = true; }
    var sess = { list: due, k: 0, flipped: false, fu: false, all: all };
    renderCard(it, sess);
  }
  function renderCard(it, s) {
    var boxes = [0, 0, 0, 0, 0, 0];
    it.cards.forEach(function (c, i) { var x = S.cards[it.id + ':' + i]; boxes[x ? x.box : 0]++; });
    var head = '<p><a href="#/block/' + it.block + '">← ' + block(it.block).name + '</a></p><h1>' + esc(it.title) + '</h1>' +
      '<div class="boxes"><span>Новые: ' + boxes[0] + '</span>' + [1, 2, 3, 4, 5].map(function (b) { return '<span>Коробка ' + b + ': ' + boxes[b] + '</span>'; }).join('') + '</div>';
    if (s.k >= s.list.length) {
      h(head + '<div class="panel" style="margin-top:14px"><div class="label ok">Сессия завершена</div><p>Карточки вернутся по расписанию: коробка 1 через день, 2 через 2 дня, 3 через 4, 4 через 8, 5 через 16.</p><div class="row"><a class="btn" href="#/deck/' + it.id + '?r=' + Date.now() + '">Ещё раз</a><a class="btn ghost" href="#/block/' + it.block + '">К блоку</a></div></div>');
      return;
    }
    var i = s.list[s.k], c = it.cards[i];
    var html = head + (s.all ? '<p class="small muted">На сегодня всё выучено. Повторяем всю колоду вне расписания.</p>' : '') +
      '<p class="muted small">Карточка ' + (s.k + 1) + ' из ' + s.list.length + '. Нажмите на карточку или пробел, чтобы перевернуть.</p>' +
      '<div class="panel flash" id="flip"><div class="side">' + (s.flipped ? 'Ответ' : 'Вопрос') + '</div>' + (s.flipped ? md(c.b) : md(c.f)) + '</div>';
    if (s.flipped) {
      if (c.x) html += '<div class="panel twist"><div class="label twist">Доп. вопрос</div>' + md(c.x) + (s.fu ? md(c.xa) : '<button class="btn sec" id="fu">Открыть ответ</button>') + '</div>';
      html += '<div class="row"><button class="btn bad" data-g="0">Не знал (1)</button><button class="btn sec" data-g="1">С трудом (2)</button><button class="btn ok" data-g="2">Знал (3)</button></div>';
    }
    h(html);
    $('#flip').onclick = function () { s.flipped = !s.flipped; renderCard(it, s); };
    var fu = $('#fu'); if (fu) fu.onclick = function () { s.fu = true; renderCard(it, s); };
    document.querySelectorAll('[data-g]').forEach(function (b) { b.onclick = function () { grade(it, s, i, +b.dataset.g); }; });
  }
  function grade(it, s, i, g) {
    var key = it.id + ':' + i, x = S.cards[key] || { box: 0 };
    x.box = g === 0 ? 1 : g === 1 ? Math.max(1, x.box) : Math.min(5, x.box + 1);
    x.due = Date.now() + INTERVALS[x.box] * DAY - 36e5; S.cards[key] = x; save();
    s.k++; s.flipped = false; s.fu = false; renderCard(it, s);
  }

  // ----- mock interview -----
  var MK = null, TICK = null;
  function viewMock(id) {
    var it = byId(id); if (!it) return notFound();
    touch(id);
    clearInterval(TICK);
    var runs = (S.mock[id] && S.mock[id].runs) || [];
    h('<p><a href="#/block/' + it.block + '">← ' + block(it.block).name + '</a></p><h1>' + esc(it.title) + '</h1>' +
      '<div class="panel">' + md(it.intro || '') + '<p class="muted">Вопросов: ' + it.questions.length + ' · ~' + it.minutes + ' мин. На каждый вопрос идёт таймер. После основного ответа интервьюер задаёт доп. вопросы по одному. В конце вы оцениваете себя по эталону.</p>' +
      (runs.length ? '<p>Прошлые попытки: ' + runs.map(function (r) { return r.pct + '% (' + new Date(r.at).toLocaleDateString() + ')'; }).join(', ') + '</p>' : '') +
      '<button class="btn" id="go">Начать интервью</button></div>');
    $('#go').onclick = function () { MK = { it: it, i: 0, phase: 'answer', fu: 0, scores: [], notes: {} }; renderMock(); };
  }
  function renderMock() {
    clearInterval(TICK);
    var it = MK.it, Q = it.questions[MK.i];
    var html = '<h1>' + esc(it.title) + '</h1><div class="row between"><span class="muted">Вопрос ' + (MK.i + 1) + ' из ' + it.questions.length + '</span><span class="timer" id="tm"></span></div>' +
      '<div class="progress"><i style="width:' + Math.round(100 * MK.i / it.questions.length) + '%"></i></div>' +
      '<div class="panel" style="margin-top:14px"><div class="label">Интервьюер</div>' + md(Q.q) + '</div>';
    var fus = Q.followups || [];
    for (var k = 0; k < MK.fu && k < fus.length; k++) html += '<div class="panel twist"><div class="label twist">Доп. вопрос ' + (k + 1) + '</div>' + md(fus[k].q) + (MK.phase === 'review' ? '<div class="fu">' + md(fus[k].a) + '</div>' : '') + '</div>';
    if (MK.phase !== 'review') {
      html += '<div class="label">Тезисы ответа (или отвечайте вслух)</div><textarea id="notes">' + esc(MK.notes[MK.i] || '') + '</textarea><div class="row" style="margin-top:10px">' +
        (MK.fu < fus.length ? '<button class="btn" id="more">Ответил(а) → следующий доп. вопрос</button>' : '<button class="btn" id="rev">Ответил(а) → сравнить с эталоном</button>') + '</div>';
    } else {
      html += '<div class="panel answer"><div class="label ok">Что ожидает интервьюер</div>' + md(Q.expect) + '</div>' +
        '<div class="panel"><div class="label">Самооценка</div><div class="row">' +
        ['0 — не ответил', '1 — частично', '2 — хорошо', '3 — отлично, с trade-offs'].map(function (t, i) { return '<button class="btn sec" data-s="' + i + '">' + t + '</button>'; }).join('') + '</div></div>';
    }
    h(html);
    var ta = $('#notes'); if (ta) ta.oninput = function () { MK.notes[MK.i] = ta.value; };
    var more = $('#more'); if (more) more.onclick = function () { MK.fu++; renderMock(); };
    var rv = $('#rev'); if (rv) rv.onclick = function () { MK.phase = 'review'; renderMock(); };
    document.querySelectorAll('[data-s]').forEach(function (b) {
      b.onclick = function () {
        MK.scores[MK.i] = +b.dataset.s;
        if (MK.i + 1 < it.questions.length) { MK.i++; MK.phase = 'answer'; MK.fu = 0; renderMock(); return; }
        var pct = Math.round(100 * MK.scores.reduce(function (a, b) { return a + b; }, 0) / (3 * it.questions.length));
        var r = S.mock[it.id] = S.mock[it.id] || { runs: [] }; r.runs.push({ pct: pct, at: Date.now() }); save();
        h('<h1>' + esc(it.title) + '</h1><div class="panel"><div class="label ok">Итог интервью</div><div class="score">' + pct + '%</div><div class="md"><table><tr><th>Вопрос</th><th>Балл</th></tr>' +
          it.questions.map(function (q, i) { return '<tr><td>' + inline(q.q.split('\n')[0].slice(0, 120)) + '</td><td>' + MK.scores[i] + ' / 3</td></tr>'; }).join('') + '</table></div>' + sourcesBox(it.sources) +
          '<div class="row"><a class="btn" href="#/mock/' + it.id + '?r=' + Date.now() + '">Ещё раз</a><a class="btn ghost" href="#/block/' + it.block + '">К блоку</a></div></div>');
      };
    });
    if (MK.phase === 'answer') {
      var left = Q.sec || 180, tm = $('#tm');
      var draw = function () { tm.textContent = (left < 0 ? '−' : '') + Math.floor(Math.abs(left) / 60) + ':' + ('0' + Math.abs(left) % 60).slice(-2); tm.className = 'timer' + (left <= 15 ? ' low' : ''); };
      draw(); TICK = setInterval(function () { left--; if (!document.body.contains(tm)) return clearInterval(TICK); draw(); }, 1000);
    }
  }

  // ----- diagrams, sources, search, settings -----
  function viewDiagrams() {
    var html = '<h1>Схемы (draw.io)</h1><p class="muted">Эталонные архитектуры к кейсам. SVG открывается в браузере, .drawio открывается в draw.io (app.diagrams.net или desktop) для правки.</p><div class="grid">';
    A.diagrams.forEach(function (d) {
      html += '<div class="card"><h3>' + esc(d.title) + '</h3><div class="muted small">' + esc(d.desc || '') + '</div><a href="diagrams/' + d.file + '.svg" target="_blank"><img loading="lazy" style="width:100%;margin-top:8px;background:#fff;border-radius:6px;border:1px solid var(--line)" src="diagrams/' + d.file + '.svg" alt=""></a>' +
        '<div class="small"><a href="diagrams/' + d.file + '.drawio" download>Скачать .drawio</a>' + (d.caseId ? ' · <a href="#/case/' + d.caseId + '">К кейсу</a>' : '') + '</div></div>';
    });
    h(html + '</div>');
  }
  function viewSources() {
    var keys = Object.keys(A.sources).sort(function (a, b) { return A.sources[a].title.localeCompare(A.sources[b].title); });
    var html = '<h1>Источники</h1><p class="muted">Весь материал опирается на эти книги, стандарты и документацию. Если ответ в кейсе расходится с вашей практикой, проверяйте по первоисточнику.</p><div class="panel"><ul>';
    keys.forEach(function (k) {
      var s = A.sources[k], used = A.items.filter(function (i) { return (i.sources || []).indexOf(k) >= 0; }).length;
      html += '<li style="margin:6px 0">' + (s.url ? '<a href="' + s.url + '" target="_blank" rel="noopener">' + esc(s.title) + '</a>' : '<b>' + esc(s.title) + '</b>') +
        (s.author ? ' — ' + esc(s.author) : '') + (s.year ? ' (' + s.year + ')' : '') + (s.note ? '<div class="small muted">' + esc(s.note) + '</div>' : '') + (used ? '<span class="small muted"> · используется в ' + used + ' мат.</span>' : '') + '</li>';
    });
    h(html + '</ul></div>');
  }
  function textOf(it) {
    var parts = [it.title, it.summary, it.context];
    (it.stages || []).forEach(function (s) { parts.push(s.title, s.prompt, s.answer); (s.followups || []).forEach(function (f) { parts.push(f.q, f.a); }); });
    (it.questions || []).forEach(function (q) { parts.push(q.q, q.explain, q.expect); (q.options || []).forEach(function (o) { parts.push(o); }); });
    (it.cards || []).forEach(function (c) { parts.push(c.f, c.b); });
    (it.sections || []).forEach(function (x) { parts.push(x.title, x.body); });
    (it.checks || []).forEach(function (x) { parts.push(x.q, x.a); });
    return parts.join(' \n ').toLowerCase();
  }
  function viewSearch(q) {
    q = decodeURIComponent(q || '').trim();
    var words = q.toLowerCase().split(/\s+/).filter(Boolean);
    var res = words.length ? A.items.filter(function (it) { var t = textOf(it); return words.every(function (w) { return t.indexOf(w) >= 0; }); }) : [];
    h('<h1>Поиск: «' + esc(q) + '»</h1><p class="muted">Найдено: ' + res.length + '. Ищется по тексту кейсов, эталонов, вопросов и карточек.</p><div class="grid">' + res.map(itemCard).join('') + '</div>');
    bindGo();
  }
  function viewSettings() {
    h('<h1>Прогресс и данные</h1><div class="panel"><p>Прогресс (ответы в кейсах, баллы, карточки) хранится в <code>localStorage</code> этого браузера и этого адреса. ' +
      'Файл, открытый с диска (file://), и сайт на GitHub Pages имеют <b>разный</b> прогресс. Переносите его экспортом и импортом.</p>' +
      '<div class="row"><button class="btn" id="exp">Экспорт прогресса (JSON)</button><label class="btn sec">Импорт JSON<input type="file" id="imp" accept=".json,application/json" hidden></label><button class="btn bad" id="rst">Сбросить всё</button></div></div>' +
      '<div class="panel"><h3 style="margin-top:0">Статистика</h3>' + statsTable() + '</div>');
    $('#exp').onclick = function () {
      var blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'interview-academy-progress-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); a.remove();
    };
    $('#imp').onchange = function (e) {
      var f = e.target.files[0]; if (!f) return; var r = new FileReader();
      r.onload = function () { try { var d = JSON.parse(r.result); if (typeof d !== 'object') throw new Error('не объект'); localStorage.setItem(KEY, JSON.stringify(d)); load(); toast('Прогресс импортирован'); viewSettings(); } catch (err) { toast('Ошибка импорта: ' + err.message); } };
      r.readAsText(f);
    };
    $('#rst').onclick = function () { if (confirm('Удалить весь прогресс? Сначала лучше сделать экспорт.')) { localStorage.removeItem(KEY); load(); toast('Сброшено'); viewSettings(); } };
  }
  function statsTable() {
    var r = '<div class="md"><table><tr><th>Блок</th><th>Уроки</th><th>Кейсы</th><th>Квизы</th><th>Карточки</th><th>Моки</th></tr>';
    BLOCKS.forEach(function (b) {
      r += '<tr><td>' + b.icon + ' ' + b.name + '</td>' + TYPE_ORDER.slice(0).sort(function (a, c) { return ['lesson', 'case', 'quiz', 'deck', 'mock'].indexOf(a) - ['lesson', 'case', 'quiz', 'deck', 'mock'].indexOf(c); }).map(function (t) {
        var its = A.items.filter(function (i) { return i.block === b.id && i.type === t; });
        return '<td>' + its.filter(itemDone).length + ' / ' + its.length + '</td>';
      }).join('') + '</tr>';
    });
    return r + '</table></div>';
  }
  function notFound() { h('<h1>Не найдено</h1><p><a href="#/">На главную</a></p>'); }

  // ---------- router ----------
  function route() {
    clearInterval(TICK);
    var hs = location.hash.replace(/^#\/?/, '').split('?')[0], p = hs.split('/');
    document.querySelectorAll('header nav a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#/' + (p[0] || '')); });
    switch (p[0]) {
      case '': case undefined: return viewHome();
      case 'block': return viewBlock(p[1]);
      case 'case': return viewCase(p[1], p[2]);
      case 'lesson': return viewLesson(p[1]);
      case 'quiz': return viewQuiz(p[1]);
      case 'deck': return viewDeck(p[1]);
      case 'mock': return viewMock(p[1]);
      case 'diagrams': return viewDiagrams();
      case 'sources': return viewSources();
      case 'search': return viewSearch(p.slice(1).join('/'));
      case 'progress': return viewSettings();
      case 'review': return viewReview();
      case 'glossary': return viewGlossary(p[1]);
      default: return notFound();
    }
  }
  document.addEventListener('click', function (e) {
    if (e.target && e.target.id === 'restart') {
      var id = location.hash.split('/')[2]; if (confirm('Стереть ответы и баллы по этому кейсу?')) { delete S.cases[id]; save(); location.hash = '#/case/' + id + '/0'; }
    }
  });
  document.addEventListener('keydown', function (e) {
    if (/INPUT|TEXTAREA/.test((e.target || {}).tagName)) return;
    if (e.key === ' ' && $('#flip')) { e.preventDefault(); $('#flip').click(); }
    if (/^[123]$/.test(e.key) && $('[data-g="' + (e.key - 1) + '"]')) $('[data-g="' + (e.key - 1) + '"]').click();
    if (e.key === '/') { e.preventDefault(); $('#q').focus(); }
  });

  function init() {
    load();
    var th = localStorage.getItem('ia.theme') || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = th;
    $('#theme').onclick = function () { th = th === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = th; localStorage.setItem('ia.theme', th); };
    $('#q').onkeydown = function (e) { if (e.key === 'Enter') location.hash = '#/search/' + encodeURIComponent(this.value); };
    window.addEventListener('hashchange', route);
    route(); updateBadge();
    window.addEventListener('hashchange', updateBadge);
  }
  A.BLOCKS = BLOCKS;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
