#!/usr/bin/env python3
"""Сборка: content/*.yaml -> data/*.js и список <script> в index.html.

Запуск:  python3 tools/build.py
Нужен только PyYAML (pip install pyyaml). Готовые data/*.js уже лежат в репозитории,
поэтому для работы тренажёра сборка не нужна: она нужна только после правки YAML.
"""
import json, re, sys, os, pathlib, yaml
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from lesson_quality import check_section, theory_overlap, MAX_OVERLAP

ROOT = pathlib.Path(__file__).resolve().parent.parent
CONTENT, DATA = ROOT / 'content', ROOT / 'data'
TYPES = {'case', 'quiz', 'deck', 'mock', 'lesson'}
REQ = {'lesson': ['sections'], 'case': ['stages', 'context'], 'quiz': ['questions'], 'deck': ['cards'], 'mock': ['questions', 'minutes']}

def validate(it, src, sources, diagrams):
    err = []
    for k in ['id', 'type', 'block', 'title']:
        if k not in it: err.append(f'{src}: нет поля {k} в {it.get("id")}')
    if it.get('type') not in TYPES: err.append(f'{src}: неизвестный type у {it.get("id")}')
    for k in REQ.get(it.get('type'), []):
        if k not in it: err.append(f'{src}: {it.get("id")} нет поля {k}')
    for s in it.get('sources', []) or []:
        if s not in sources: err.append(f'{src}: {it["id"]} неизвестный источник {s}')
    ds = list(it.get('diagrams', []) or []) + list(it.get('contextDiagrams', []) or [])
    for sec in it.get('sections', []) or []:
        if not sec.get('title') or not sec.get('body'): err.append(f'{src}: {it["id"]} раздел без title/body')
        ds += sec.get('diagrams', []) or []
    for i, tk in enumerate(it.get('tasks', []) or []):
        err.extend(validate_task(tk, f'{src}: {it.get("id")} задание {i}'))
    if it.get('next') and not str(it['next']).split('/')[0] in TYPES | {'block'}: err.append(f'{src}: {it["id"]} странный next')
    for st in it.get('stages', []) or []:
        for k in ['title', 'prompt', 'answer']:
            if not st.get(k): err.append(f'{src}: {it["id"]} этап без {k}')
        ds += st.get('diagrams', []) or []
    for d in ds:
        if d not in diagrams: err.append(f'{src}: {it["id"]} нет схемы {d}')
    for q in it.get('questions', []) or []:
        if it['type'] == 'quiz':
            c = q.get('correct'); n = len(q.get('options', []))
            cs = c if isinstance(c, list) else [c]
            if not all(isinstance(x, int) and 0 <= x < n for x in cs): err.append(f'{src}: {it["id"]} плохой correct в «{q.get("q","")[:40]}»')
    return err

def validate_task(tk, where):
    err, t = [], tk.get('type')
    if t == 'classify':
        for x in tk.get('items') or []:
            if isinstance(x.get('b'), str) and x['b'].strip().isdigit(): x['b'] = int(x['b'])
    for k in ('blocks', 'items'):
        for b in tk.get(k) or []:
            bs = b if isinstance(b, str) else (b.get('t') if isinstance(b, dict) else '')
            if isinstance(bs, str) and bs.count('(') != bs.count(')'):
                err.append(f'{where}: «{bs}» — похоже, запятая разрезала элемент (возьмите в кавычки)')
    if t == 'choice':
        if not tk.get('options') or not any(o.get('ok') for o in tk['options']): err.append(f'{where}: choice без верного варианта')
        else:
            ok = [o for o in tk['options'] if o.get('ok')]; bad = [o for o in tk['options'] if not o.get('ok')]
            if len(ok) > 1 and len(bad) < 2: err.append(f'{where}: «выберите все» — нужно минимум 2 неверных варианта (сейчас {len(bad)})')
            if len(ok) == 1 and bad:
                r = len(ok[0]['t']) / (sum(len(o['t']) for o in bad) / len(bad))
                if r > 1.6: err.append(f'{where}: верный вариант в {r:.1f} раза длиннее неверных — выдаёт ответ, выровняйте длину')
    elif t == 'order':
        if len(tk.get('items') or []) < 3: err.append(f'{where}: order меньше 3 шагов')
    elif t == 'match':
        if len(tk.get('pairs') or []) < 2 or not all(isinstance(p, list) and len(p) == 2 for p in tk['pairs']): err.append(f'{where}: match плохие pairs')
    elif t == 'classify':
        nb = len(tk.get('buckets') or [])
        if nb < 2 or not all(isinstance(x.get('b'), int) and 0 <= x['b'] < nb for x in tk.get('items') or [{}]): err.append(f'{where}: classify плохие buckets/items')
    elif t == 'assemble':
        blocks = set(tk.get('blocks') or []); ids = set()
        for sl in tk.get('slots') or []:
            ids.add(sl.get('id'))
            if not sl.get('ok') or sl['ok'][0] not in blocks: err.append(f'{where}: слот {sl.get("id")} — верного блока нет в палитре')
        for row in tk.get('layout') or []:
            for c in row:
                if c not in ('->', '<->', '↓') and not str(c).startswith('=') and c not in ids: err.append(f'{where}: в layout неизвестная ячейка {c}')
        if len(blocks) <= len(ids): err.append(f'{where}: в палитре нет лишних блоков')
    elif t == 'fix':
        if not any(l.get('bad') for l in tk.get('lines') or []): err.append(f'{where}: fix без ошибочных строк')
    else: err.append(f'{where}: неизвестный тип задания {t}')
    return err

def load_tasks():
    tasks = {}
    for f in sorted((CONTENT / 'tasks').glob('*.yaml')) if (CONTENT / 'tasks').exists() else []:
        d = yaml.safe_load(quote_plain(f.read_text(encoding='utf-8'))) or {}
        for cid, stages in d.items():
            tasks[cid] = (f.name, stages)
    return tasks

def load_extras():
    ex = {}
    for f in sorted((CONTENT / 'extras').glob('*.yaml')) if (CONTENT / 'extras').exists() else []:
        d = yaml.safe_load(quote_plain(f.read_text(encoding='utf-8'))) or {}
        for lid, v in d.items(): ex[lid] = (f.name, v)
    return ex

def apply_extras(it, extras, errors):
    if it.get('id') not in extras: return
    fname, v = extras.pop(it['id'])
    if it.get('type') != 'lesson': errors.append(f'extras/{fname}: {it["id"]} не урок'); return
    it['sections'] = (it.get('sections') or []) + (v.get('sections') or [])
    it['tasks'] = (it.get('tasks') or []) + (v.get('tasks') or [])
    it['checks'] = (it.get('checks') or []) + (v.get('checks') or [])

def load_depth():
    dp = {}
    for f in sorted((CONTENT / 'depth').glob('*.yaml')) if (CONTENT / 'depth').exists() else []:
        d = yaml.safe_load(quote_plain(f.read_text(encoding='utf-8'))) or {}
        for lid, v in d.items(): dp[lid] = (f.name, v)
    return dp

def apply_depth(it, depth, errors):
    if it.get('id') not in depth: return
    fname, v = depth.pop(it['id'])
    secs = it.get('sections') or []
    for idx, patch in (v or {}).items():
        if not isinstance(idx, int) or idx >= len(secs): errors.append(f'depth/{fname}: {it["id"]} нет раздела {idx}'); continue
        sec = secs[idx]
        if patch.get('title_check') and not sec['title'].startswith(patch['title_check']): errors.append(f'depth/{fname}: {it["id"]}#{idx} заголовок не совпал: {sec["title"]}')
        if patch.get('theory'): sec['theory'] = ((sec.get('theory') or '') + '\n' + patch['theory']).strip()
        sec['examples'] = (sec.get('examples') or []) + (patch.get('examples') or [])
        if patch.get('diagrams'): sec['diagrams'] = list(dict.fromkeys((sec.get('diagrams') or []) + patch['diagrams']))
        if patch.get('visual'): sec['visual'] = patch['visual']

# Общеизвестные сокращения и слова капсом, которым не нужна подсказка
GL_KNOWN = '''API HTTP HTTPS AI БД POST GET PUT PATCH DELETE HEAD OPTIONS IP JSON XML ID REST SQL TCP UDP URL QA PO RFC ISO IEC IEEE
ФЗ РФ ПО ИТ IT UI HR KPI CI CD PDF ОС ГБ КБ SMS QR STAR ТЗ ГОСТ ФИО НДС CRM ERP SDK HTML UTC UUID AWS GPU ML DNS TLS OSI
SELECT WHERE BY JOIN FROM UPDATE HAVING AND ORDER GROUP NULL LEFT INNER OVER COUNT SUM SET LIMIT DESC INSERT AS FULL ON FOR OR NOT
UNKNOWN PAID EXPIRED NEW FAILED SENT DONE OPEN CREATED ДАННЫХ НЕ НЕТ ТРЕБУЕТ ПРОВЕРК OK SA RUB DEEP CROSS ACK SYN L4 L7 WS SP
LLM01 LLM02 LLM03 LLM04 LLM05 LLM06 LLM07 LLM08 LLM09 LLM10 XA XOR DLR SEI NIST RMF BABOK SBI DACI RASCI RAPID SDLC ФТ ИБ DDIA DDD CRUD AVG
EXPLAIN P0 P3 DR UAT TCO ДЦ ICMP FTP RANK LAG EXISTS E2E AP SRS SSO NAT PIN QUIC XSS ER СУБД DSS PCI ROW NUMBER'''

def load_angles():
    """content/angles/*.yaml: id урока → номер раздела → why/ask/mistake («Почему так / Как спросят / Типичная ошибка»)."""
    res = {}
    for f in sorted((CONTENT / 'angles').glob('*.yaml')) if (CONTENT / 'angles').exists() else []:
        d = yaml.safe_load(quote_plain(f.read_text(encoding='utf-8'))) or {}
        for lid, secs in d.items():
            for idx, a in (secs or {}).items(): res[(lid, idx)] = (f.name, a)
    return res

def load_by_lesson(path):
    """Файл/папка вида «id урока → значение»: content/memos/*.yaml и content/meta/asof.yaml."""
    res = {}
    files = sorted(path.glob('*.yaml')) if path.is_dir() else ([path] if path.exists() else [])
    for f in files:
        for lid, v in (yaml.safe_load(f.read_text(encoding='utf-8')) or {}).items(): res[lid] = v
    return res

def apply_angles(it, angles, errors):
    for i, sec in enumerate(it.get('sections') or []):
        k = (it.get('id'), i)
        if k not in angles: continue
        fname, a = angles.pop(k)
        miss = [x for x in ('why', 'ask', 'mistake') if not a.get(x)]
        if miss: errors.append(f'angles/{fname}: {k[0]}#{i} нет {miss}')
        sec['angles'] = {x: a.get(x) for x in ('why', 'ask', 'mistake')}
        sec.pop('theory', None)  # пересказ таблицы заменён углами подачи

def apply_tasks(it, tasks, errors):
    if it.get('id') not in tasks: return
    fname, stages = tasks.pop(it['id'])
    for idx, tk in (stages or {}).items():
        where = f'tasks/{fname}: {it["id"]}#{idx}'
        if tk.get('type') == 'classify':
            for x in tk.get('items') or []:
                if isinstance(x.get('b'), str) and x['b'].strip().isdigit(): x['b'] = int(x['b'])
        if it.get('type') == 'case':
            if not isinstance(idx, int) or idx >= len(it['stages']): errors.append(f'{where}: нет такого этапа'); continue
            errors.extend(validate_task(tk, where)); it['stages'][idx]['task'] = tk
        elif it.get('type') == 'lesson':
            it.setdefault('tasks', [])
            errors.extend(validate_task(tk, where)); it['tasks'].append(tk)

KEYS = 'body|f|b|x|xa|q|a|explain|expect|title|summary|prompt|answer|intro|context|takeaways|level|t|why|label|distractors|industry|text|theory|title_check|ask|mistake'
LINE = re.compile(r'^(\s*(?:- )?(?:' + KEYS + r'): )(.+)$')

def quote_plain(text):
    """Разрешает писать в YAML значения с двоеточиями без кавычек: оборачивает их в кавычки."""
    out = []
    for line in text.split('\n'):
        m = LINE.match(line)
        if m and not re.match(r'^[|>"\'\[{]', m.group(2)):
            line = m.group(1) + json.dumps(m.group(2), ensure_ascii=False)
        out.append(line)
    return '\n'.join(out)

def _first_sentence(text):
    t = re.sub(r'~~~.*?~~~', ' ', text or '', flags=re.S)
    t = '\n'.join(l for l in t.split('\n') if not l.strip().startswith('|'))
    t = re.sub(r'[*_`>#]', '', t)
    t = re.sub(r'^\s*(?:[-•]|\d+[.)])\s*', '', t, flags=re.M)
    t = re.sub(r'\s+', ' ', t).strip()
    sents = re.findall(r'.+?[.!?](?=\s|$)', t)
    out = ''
    for x in sents:
        if len(out) + len(x) > 420 and out: break
        out += x
        if len(out) > 160: break
    return (out or t[:220]).strip()

def make_memo(it):
    # Памятка: по одной ключевой мысли на раздел (первое предложение теории или текста раздела)
    out = []
    for sec in it.get('sections') or []:
        title = sec.get('title', '')
        if sec.get('kind') == 'example' or title.startswith(('Пример из практики', 'Иллюстрация')): continue
        point = _first_sentence(sec.get('theory') or sec.get('body') or '')
        terms = [x.strip() for x in dict.fromkeys(re.findall(r'\*\*([^*]{2,40})\*\*', sec.get('body') or '')) if ':' not in x and len(x.strip()) > 2 and not x.strip()[0].islower()][:6]
        if point: out.append({'t': title, 'p': point, 'k': terms})
    return out

def main():
    srcjs = (DATA / 'sources.js').read_text(encoding='utf-8')
    sources = set(re.findall(r'^\s{2}([a-z0-9]+):\s*\{', srcjs, re.M))
    diagrams = set(p.stem for p in (ROOT / 'diagrams').glob('*.svg'))
    files, ids, errors, stats = [], set(), [], {}
    tasks = load_tasks()
    extras = load_extras()
    depth = load_depth()
    angles = load_angles()
    memos = load_by_lesson(CONTENT / 'memos')
    asof = load_by_lesson(CONTENT / 'meta' / 'asof.yaml')
    quality = []
    for f in sorted(CONTENT.glob('*.yaml')):
        items = yaml.safe_load(quote_plain(f.read_text(encoding='utf-8'))) or []
        for it in items:
            apply_tasks(it, tasks, errors)
            apply_extras(it, extras, errors)
            apply_depth(it, depth, errors)
            apply_angles(it, angles, errors)
            if it.get('id') in memos:
                it['memo'] = memos.pop(it['id']); it['memoManual'] = 1
                if not all(x.get('t') and x.get('p') and x.get('k') for x in it['memo']): errors.append(f'memos: {it["id"]} пункт без t, p или k')
            if it.get('id') in asof: it['asof'] = asof.pop(it['id'])
            if it.get('type') == 'lesson' and not it.get('memo'): it['memo'] = make_memo(it)
            if it.get('type') == 'lesson' and it.get('block') != 'me':
                for i, sec in enumerate(it.get('sections') or []):
                    if sec.get('kind') == 'example' or sec.get('title', '').startswith(('Пример из практики', 'Иллюстрация')): continue
                    p = check_section(sec)
                    ov = theory_overlap(sec)
                    if ov >= MAX_OVERLAP: p.append(f'theory на {ov:.0%} повторяет текст раздела — замените углами подачи (content/angles)')
                    if p: quality.append(f'{it["id"]}#{i} «{sec["title"][:40]}»: ' + ', '.join(p))
            errors += validate(it, f.name, sources, diagrams)
            if it.get('id') in ids: errors.append(f'{f.name}: дубликат id {it.get("id")}')
            ids.add(it.get('id'))
            k = (it.get('block'), it.get('type')); stats[k] = stats.get(k, 0) + 1
        out = DATA / (f.stem + '.js')
        out.write_text('/* СГЕНЕРИРОВАНО из content/' + f.name + ' (python3 tools/build.py). Правьте YAML. */\nACADEMY.add(' +
                       json.dumps(items, ensure_ascii=False, indent=1) + ');\n', encoding='utf-8')
        files.append(out.name)
    # Личный контент: content/private/*.yaml -> data/private.js (оба в .gitignore)
    priv = sorted((CONTENT / 'private').glob('*.yaml')) if (CONTENT / 'private').exists() else []
    pitems = []
    for f in priv:
        items = yaml.safe_load(quote_plain(f.read_text(encoding='utf-8'))) or []
        for it in items:
            errors.extend(validate(it, 'private/' + f.name, sources, diagrams))
            if it.get('id') in ids: errors.append(f'private/{f.name}: дубликат id {it.get("id")}')
            ids.add(it.get('id')); k = (it.get('block'), it.get('type')); stats[k] = stats.get(k, 0) + 1
        pitems += items
    if pitems:
        (DATA / 'private.js').write_text('/* ЛИЧНОЕ. Не коммитить (в .gitignore). */\nACADEMY.add(' + json.dumps(pitems, ensure_ascii=False, indent=1) + ');\n', encoding='utf-8')
    idx = ROOT / 'index.html'
    html = idx.read_text(encoding='utf-8')
    tags = '\n'.join(f'<script src="data/{n}"></script>' for n in files)
    tags += '\n<!-- Личный блок: есть только у владельца, в публичном репозитории отсутствует -->\n<script src="data/private.js" onerror="this.remove()"></script>'
    html = re.sub(r'<!-- DATA:BEGIN -->.*?<!-- DATA:END -->', '<!-- DATA:BEGIN -->\n' + tags + '\n<!-- DATA:END -->', html, flags=re.S)
    idx.write_text(html, encoding='utf-8')
    for k in sorted(stats): print(f'{k[0]:12} {k[1]:6} {stats[k]}')
    print('Всего материалов:', sum(stats.values()))
    # Глоссарий: content/glossary/*.yaml -> data/glossary.js
    gl = []
    for f in sorted((CONTENT / 'glossary').glob('*.yaml')) if (CONTENT / 'glossary').exists() else []:
        gl += yaml.safe_load(f.read_text(encoding='utf-8')) or []
    seen_t = set()
    for g in gl:
        if not g.get('t') or not g.get('d'): errors.append(f'glossary: нет t или d: {g}')
        for form in [g.get('t')] + (g.get('aka') or []):
            if form in seen_t: errors.append(f'glossary: дубликат {form}')
            seen_t.add(form)
    (DATA / 'glossary.js').write_text('/* СГЕНЕРИРОВАНО из content/glossary (python3 tools/build.py). */\nACADEMY.glossary = ' + json.dumps(gl, ensure_ascii=False, indent=0) + ';\n', encoding='utf-8')
    # Аббревиатуры, которые встречаются часто, но не объяснены в глоссарии (подсказка, не ошибка)
    if gl:
        alltext = '\n'.join(p.read_text(encoding='utf-8') for p in list(CONTENT.glob('*.yaml')) + list(CONTENT.glob('*/*.yaml')) if 'glossary' not in str(p) and 'private' not in str(p))
        alltext = re.sub(r'~~~.*?~~~', ' ', alltext, flags=re.S)
        cnt = {}
        for a in re.findall(r'(?<![A-Za-zА-Яа-яЁё0-9])([A-ZА-ЯЁ][A-ZА-ЯЁ0-9]{1,6})(?![A-Za-zА-Яа-яЁё0-9])', alltext): cnt[a] = cnt.get(a, 0) + 1
        known = set(GL_KNOWN.split())
        miss = sorted((a for a, n in cnt.items() if n >= 5 and a not in seen_t and a not in known), key=lambda a: -cnt[a])
        if miss: print('\nГЛОССАРИЙ: частые аббревиатуры без определения (добавьте в content/glossary или в GL_KNOWN): ' + ', '.join(f'{a}×{cnt[a]}' for a in miss))
    for lid in memos: errors.append(f'memos: нет урока {lid}')
    for lid in asof: errors.append(f'meta/asof.yaml: нет урока {lid}')
    for k in angles: errors.append(f'angles/{angles[k][0]}: нет урока или раздела {k[0]}#{k[1]}')
    for lid in depth: errors.append(f'depth/{depth[lid][0]}: нет урока {lid}')
    if quality:
        print(f'\nКАЧЕСТВО УРОКОВ: {len(quality)} разделов не дотягивают (≥6 предложений, примеры из ≥2 отраслей, наглядность):')
        if os.environ.get('QUALITY_REPORT'): [print(' -', q) for q in quality]
        if os.environ.get('STRICT', '1') == '1': errors.append(f'{len(quality)} разделов уроков не проходят проверку качества (QUALITY_REPORT=1 — список)')
    for lid in extras: errors.append(f'extras/{extras[lid][0]}: нет урока {lid}')
    for cid in tasks: errors.append(f'tasks/{tasks[cid][0]}: нет материала {cid}')
    if errors:
        print('\nОШИБКИ:'); [print(' -', e) for e in errors]; sys.exit(1)

if __name__ == '__main__':
    main()
