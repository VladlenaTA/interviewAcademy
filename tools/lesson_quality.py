"""Проверка насыщенности уроков: в каждом разделе ≥6 предложений теории, примеры минимум из 2 отраслей, наглядный материал."""
import re
MIN_SENT = 6
def strip_md(t):
    out, code = [], False
    for l in (t or '').split('\n'):
        if l.strip().startswith('~~~'): code = not code; continue
        if code or l.strip().startswith('|'): continue
        out.append(l)
    return '\n'.join(out)
def sentences(t):
    t = strip_md(t)
    t = re.sub(r'`[^`]*`', 'x', t)
    t = re.sub(r'\b(т\. ?е|т\. ?д|т\. ?п|напр|см|ст|п|гл|рис|др|млн|млрд|тыс|руб|у\.е|с|мин|ч|г)\.', r'\1', t)
    parts = re.split(r'(?<=[.!?])\s+|\n\s*[-*\d]+[.)]?\s+', t)
    return [p for p in parts if len(re.findall(r'[A-Za-zА-Яа-яЁё]{2,}', p)) >= 4]
def has_visual(sec):
    txt = (sec.get('body') or '') + '\n'.join((e.get('text') or '') for e in sec.get('examples') or [])
    return bool(sec.get('diagrams')) or bool(re.search(r'^\s*\|.+\|', txt, re.M)) or '~~~' in txt
def check_section(sec):
    probs = []
    n = len(sentences((sec.get('body') or '') + '\n' + (sec.get('theory') or '')))
    if n < MIN_SENT: probs.append(f'теории {n} предл.')
    inds = {e.get('industry') for e in sec.get('examples') or [] if e.get('text')}
    if len(inds) < 2: probs.append(f'примеров из отраслей: {len(inds)}')
    if not has_visual(sec): probs.append('нет наглядного материала')
    return probs
