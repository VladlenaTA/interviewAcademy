#!/usr/bin/env python3
"""Сборка: content/*.yaml -> data/*.js и список <script> в index.html.

Запуск:  python3 tools/build.py
Нужен только PyYAML (pip install pyyaml). Готовые data/*.js уже лежат в репозитории,
поэтому для работы тренажёра сборка не нужна: она нужна только после правки YAML.
"""
import json, re, sys, pathlib, yaml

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

KEYS = 'body|f|b|x|xa|q|a|explain|expect|title|summary|prompt|answer|intro|context|takeaways|level'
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

def main():
    srcjs = (DATA / 'sources.js').read_text(encoding='utf-8')
    sources = set(re.findall(r'^\s{2}([a-z0-9]+):\s*\{', srcjs, re.M))
    diagrams = set(p.stem for p in (ROOT / 'diagrams').glob('*.svg'))
    files, ids, errors, stats = [], set(), [], {}
    for f in sorted(CONTENT.glob('*.yaml')):
        items = yaml.safe_load(quote_plain(f.read_text(encoding='utf-8'))) or []
        for it in items:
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
    if errors:
        print('\nОШИБКИ:'); [print(' -', e) for e in errors]; sys.exit(1)

if __name__ == '__main__':
    main()
