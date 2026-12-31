# ADM_study-notes.md -> ADM.json (강의·문제·단어)
# 강의는 노트의 문장을 강의 순서로 다시 엮어서 만든다. 노트를 고치고 다시 돌리면 강의도 바뀐다.
# 사용: python build_adm.py ADM_study-notes.md ADM.json
import re, json, sys, os
src, out = (sys.argv[1:] + ['', ''])[:2]
text = open(src, encoding='utf-8-sig').read().replace('\r\n', '\n')

def section(x, name):
    m = re.search(r'(?ms)^### [^\n]*' + name + r'[^\n]*\n(.*?)(?=^### |^---\s*$|^<a id=|\Z)', x)
    return m.group(1).strip() if m else ''

def quote(s):
    lines = [re.sub(r'^>\s?', '', l).strip() for l in s.split('\n') if l.startswith('>')]
    return '\n'.join(l.strip('*') for l in lines if l)

def rows(s):
    r = [[c.strip() for c in l.strip().strip('|').split('|')] for l in s.split('\n') if l.startswith('|')]
    return r[2:]

# ---------- 강의 만들기 ----------
DIC = dict(l.rstrip('\n').split('\t') for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'say_dict.txt'), encoding='utf-8') if '\t' in l)
ABC = dict(zip('ABCDEFGHIJKLMNOPQRSTUVWXYZ', '에이 비 씨 디 이 에프 지 에이치 아이 제이 케이 엘 엠 엔 오 피 큐 알 에스 티 유 브이 더블유 엑스 와이 지'.split()))
EMOJI = re.compile('[\U0001F000-\U0001FAFF\u2190-\u21FF\u2300-\u23FF\u2460-\u24FF\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D▼▶■●]+')

def clean(s):
    s = re.sub(r'<br\s*/?>', ' ', s)
    s = re.sub(r'`([^`]*)`', r'\1', s)
    return re.sub(r'[ \t]+', ' ', s).strip()

def nobold(s):
    return s.replace('**', '').strip()

def ye(s):
    c = ord(speak(s)[-1:] or '가'); return '이에요' if 0xAC00 <= c <= 0xD7A3 and (c - 0xAC00) % 28 else '예요'

def word(k):
    """사전에 없으면 복수형 s 를 떼고 찾아 본다"""
    if k in DIC: return DIC[k]
    if k.endswith('s') and k[:-1] in DIC and not k.endswith('ss'):
        v = DIC[k[:-1]]
        return v[:-1] + '츠' if k.endswith('ts') and v.endswith('트') else v + ('시즈' if re.search('(c|s|g|ch)es$', k) else '스' if k[-2] in 'kpft' else '즈')
    return None

def speak(s, eq=', '):
    """한국어 목소리가 읽을 글: 영어 용어를 한글 발음으로"""
    s = nobold(clean(s))
    s = s.replace('✅', ' 맞아요 ').replace('⭕', ' 맞아요 ').replace('❌', ' 아니에요 ').replace('≠', ', 와는 달라요, ')
    s = re.sub(r'\s*(→|⇒|➡️?)\s*', ', ', s)
    s = re.sub(r'^\s*=\s*', '', s); s = re.sub(r'\s+=\s+', eq, s)
    for i, w in enumerate(('첫째', '둘째', '셋째', '넷째', '다섯째')): s = re.sub('①②③④⑤'[i] + r'(?=\([^)]*\)[가-힣]|[은는이가을를도])', w, s).replace('①②③④⑤'[i], ', ' + w + ', ')
    s = re.sub(r'\s*\([^()]*\)(?=[가-힣])', '', s)
    s = re.sub(r'(?<=[가-힣])\s*\([A-Za-z][A-Za-z \-/&,.]*\)', '', s)
    s = re.sub(r'\s*\(([^()]*)\)', r', \1, ', s)
    s = re.sub(r'\s+[+/·]\s+', ', ', s)
    s = re.sub(r'["“”‘’]', '', s); s = re.sub(r"(?<![A-Za-z])'|'(?![A-Za-z])", '', s); s = re.sub(r'[\[\]{}<>|_#]', ' ', s)
    s = EMOJI.sub(' ', s)
    s = s.replace('...', ' ').replace('…', ' ').replace('~', ' ')
    def run(m):
        words = re.split(r'[ ]+', m.group(0)); out = []; i = 0
        while i < len(words):
            for n in range(min(4, len(words) - i), 0, -1):
                k = ' '.join(words[i:i + n]).lower().rstrip("'")
                if word(k) and not (n == 1 and words[i].isupper() and len(words[i]) == 1):
                    out.append(word(k)); i += n; break
            else:
                w = words[i]
                if w.isupper() and 1 <= len(w) <= 5: out.append(''.join(ABC[c] for c in w if c in ABC))
                elif '-' in w and all(x.lower() in DIC for x in w.split('-') if x): out.append(' '.join(DIC[x.lower()] for x in w.split('-') if x))
                else: out.append(w)
                i += 1
        return ' '.join(out)
    s = re.sub(r"[A-Za-z][A-Za-z'-]*(?: [A-Za-z][A-Za-z'-]*)*", run, s)
    s = re.sub(r'\s*,\s*(,\s*)+', ', ', s)
    s = re.sub(r'\s+([,.!?])', r'\1', s)
    s = re.sub(r',\s*(?=[.!?])', '', s)
    return re.sub(r'\s+', ' ', s).strip(' ,')

def ko(t, wait=None, say=None):
    t = clean(t); v = say if say is not None else speak(t); o = {'t': t}
    if v != t: o['say'] = v
    if wait: o['wait'] = wait
    return o

def en(t):
    t = nobold(clean(t)); v = re.sub(r'\s*~\s*|\s*\.\.\.\s*|…', ' something ', t).strip()
    v = re.sub(r'\bsomething\s*$', '', v).strip(' ,')
    o = {'t': t, 'en': True}
    if v and v != t: o['say'] = v
    return o

def sents(s):
    """마침표가 없는 짧은 조각은 앞 문장에 붙인다"""
    out = []
    for p in re.split(r'(?<=[요다죠까네][.!?])\s+|(?<=[^.][.!?]\*\*)\s+(?!=)|(?<=[.!?]["”’])\s+', clean(s)):
        if not p.strip(): continue
        if out and len(nobold(p)) < 6: out[-1] += ' ' + p
        else: out.append(p.strip())
    return out

def pairs(q, k):
    out = []
    for a, b in zip(q.split('\n'), k.split('\n')):
        sa = re.split(r'(?<=[a-z0-9)"”][.?!])\s+(?=[A-Z])', a); sb = re.split(r'(?<=[.?!])\s+', b)
        out += list(zip(sa, sb)) if len(sa) == len(sb) else [(a, b)]
    return out

def table(s):
    ls = [l for l in s.split('\n') if l.startswith('|')]
    return [[clean(c) for c in l.strip().strip('|').split('|')] for l in ls[2:]], [clean(c) for c in ls[0].strip().strip('|').split('|')] if ls else []

NUM = {1: '하나', 2: '두 개', 3: '세 개', 4: '네 개'}
DRAW = ['그림으로 그려 보면 이런 모습이에요.', '화면으로 보면 이렇게 돼요.', '한눈에 보이게 정리하면 이래요.', '이 그림을 같이 볼까요?']

def story(raw, no):
    items, lines, more = [], [], []
    main, _, extra = raw.partition('**🔁 한 걸음 더**')
    main = re.sub(r'(?m)^---\s*$', '', main)
    head = False
    toks = re.split(r'(?ms)(^```.*?^```\s*$|(?:^\|[^\n]*(?:\n|\Z))+)', main)
    for t in toks:
        if not t.strip(): continue
        if t.startswith('```'):
            body = re.sub(r'\A```[^\n]*\n|\n?```\s*\Z', '', t)
            if head and lines:
                items.append({'k': 'box', 'at': len(lines) - 1, 'text': body, 'mono': True}); lines[-1]['wait'] = 3000
            else:
                items.append({'k': 'box', 'at': len(lines), 'text': body, 'mono': True}); lines.append(ko(DRAW[(no + len(items)) % len(DRAW)], wait=2500))
            head = False
        elif t.startswith('|'):
            r, h = table(t)
            items.append({'k': 'table', 'at': len(lines), 'head': h, 'rows': r})
            lines.append(ko('표로 정리하면 이래요.', wait=2500))
        else:
            for l in t.split('\n'):
                l = re.sub(r'^(>\s*|[-*]\s+)', '', l.strip()).strip()
                if not l: continue
                if l.startswith('👉'):
                    c = l[1:].strip()
                    items.append({'k': 'card', 'at': len(lines), 'icon': '👉', 'title': nobold(clean(c))})
                    lines.append(ko('정리하면, ' + nobold(c), say='정리하면, ' + speak(c, ', 바로 ')))
                    continue
                h = nobold(l)
                if re.match(r'^\*\*[^*]+\*\*(\s*\(.*\))?:?$', l) and speak(l):
                    head = True
                    lines.append(ko(l, say={'전': '바꾸기 전이에요.', '후': '바꾼 뒤예요.'}.get(h)))
                    continue
                for s in sents(l):
                    if speak(s): lines.append(ko(s)); head = False
    for l in extra.replace('---', '').split('\n'):
        for s in sents(l.strip()):
            if speak(s): more.append(ko(s))
    return items, lines, more

def lecture(q, x, mine):
    no = q['no']; sc = []; ans = letters(q['ans']); T = q['title']
    concepts, _ = table(section(x, '기본 개념').split('**헷갈리는')[0])
    add = lambda name, title, items, lines: lines and sc.append({'name': name, 'title': title, 'items': items, 'lines': lines})
    add('시작', T, [{'k': 'card', 'at': 1, 'icon': '📌', 'title': '오늘의 주제', 'text': T}] +
        ([{'k': 'card', 'at': 2, 'icon': '🔑', 'title': '오늘 나올 용어', 'text': ' · '.join(nobold(re.sub(r'\s*\(.*?\)', '', c[0])) for c in concepts[:4])}] if concepts else []),
        [ko('안녕하세요! 이번에는 %d번 문제를 같이 볼게요.' % no), ko('오늘의 주제는, ' + T + ye(T) + '.')] +
        ([ko('이런 용어들이 나와요. 하나씩 풀어 드릴 테니 걱정 마세요!')] if concepts else []) + [ko('먼저 영어 문제를 한 문장씩 들어 볼까요?')])
    items, lines = [], []
    for a, b in pairs(q['q'], q['ko']):
        items.append({'k': 'en', 'at': len(lines), 'text': a}); lines += [en(a), ko(b)]
    add('영어 문제', '문제를 한 문장씩 읽어요', items, lines)
    tips = []
    for l in x.split('\n'):
        if l.startswith('💡') and '비유' not in l[:12] and l not in tips: tips.append(l)
    items, lines = [], [ko('문제에서 꼭 잡아야 할 영어 표현을 볼게요.')]
    for l in tips[:5]:
        b = clean(l[1:]); m = re.match(r'^\*\*(.+?)\*\*\s*=\s*(.+)$', b)
        if m and re.match(r"^[A-Za-z~]", m.group(1)) and not re.search('[가-힣]', m.group(1)):
            items.append({'k': 'card', 'at': len(lines), 'icon': '💡', 'title': m.group(1), 'text': m.group(2)})
            lines.append(en(m.group(1))); lines += [ko(s) for s in sents(m.group(2))]
        else:
            items.append({'k': 'card', 'at': len(lines), 'icon': '💡', 'title': '', 'text': b}); lines += [ko(s) for s in sents(b)]
    if tips: add('핵심 찾기', '이 표현만 알면 문제가 읽혀요', items, lines)
    items, lines = [], [ko('이 문제를 풀려면 알아야 할 용어예요.')]
    for c in concepts[:6]:
        items.append({'k': 'card', 'at': len(lines), 'icon': '📘', 'title': nobold(c[0]), 'text': c[-1]})
        lines.append(ko('%s. %s' % (nobold(c[0]), c[-1]), say='%s. %s' % (speak(re.sub(r'\s*\(.*?\)', '', c[0])), speak(c[-1]))))
    if concepts: add('기본 개념', '용어부터 잡고 가요', items, lines)
    n = len(ans)
    items, lines = [], [ko('이제 보기를 볼게요. 정답은 %s예요.' % NUM[n] if n > 1 else '이제 보기를 볼게요. 정답은 하나예요.')]
    for o in q['opts']:
        items.append({'k': 'opt', 'at': len(lines), 'id': o['id'], 'text': o['t'], 'ko': o['ko']})
        lines += [dict(en(o['t']), t='%s. %s' % (o['id'], nobold(o['t'])), say='%s. %s' % (o['id'], en(o['t']).get('say') or nobold(o['t']))), ko('%s. %s' % (o['id'], nobold(o['ko'])), say=speak(o['ko']))]
    lines.append(ko('잠깐 시간을 드릴게요. 직접 골라 보세요! 🤔', wait=8000))
    add('직접 골라 보기', '정답 %s 골라 보세요' % ('하나를' if n == 1 else NUM[n] + '를'), items, lines)
    si, sl, more = story(section(x, '이야기로 보면'), no)
    m = re.search(r'(?m)^💡 \*\*비유:?\*\*:?\s*(.+)$', x)
    if m:
        si.append({'k': 'card', 'at': len(sl), 'icon': '🧩', 'title': '비유하면', 'text': clean(m.group(1))})
        for i, t in enumerate(sents(m.group(1))): sl.append(ko(t, say=('비유하자면, ' if not i else '') + speak(t)))
    add('이야기', '상황을 그려 볼게요', si, sl)
    def explain(ops, mark, first):
        items, lines = [], [ko(first)]
        for o in ops:
            why = sents(o['why'].replace('\n', ' ')) or [o['ko']]
            items.append({'k': 'opt', 'at': 0, 'id': o['id'], 'text': o['t'], 'sub': o['ko'], 'mark': mark, 'markAt': len(lines)})
            if len(o['t'].split()) <= 9: lines.append(ko('%s. %s' % (o['id'], nobold(o['t'])), say='보기 %s. %s' % (ABC[o['id']], speak(o['t']))) if re.search('[가-힣]', o['t']) else dict(en(o['t']), t='%s. %s' % (o['id'], nobold(o['t']))))
            else: lines.append(ko('%s. %s' % (o['id'], nobold(o['ko'])), say='보기 %s. %s' % (ABC[o['id']], speak(o['ko']))))
            lines += [ko(s) for s in why if speak(s)]
        return items, lines
    A = ', '.join(ans)
    i1, l1 = explain([o for o in q['opts'] if o['id'] in ans], 'o', '정답은 %s예요. 왜 그런지 볼게요.' % A)
    if sorted(mine) != sorted(ans):
        i1.append({'k': 'card', 'at': len(l1), 'icon': '⚠️', 'title': '덤프 정답 %s / Claude 판단 %s' % (A, ', '.join(mine)), 'text': '기능으로 따져 보면 답이 달라질 수 있어요'})
        l1 += [ko('그런데 이 문제는 조심해야 해요. 덤프 정답은 %s인데, 실제 기능으로 따져 보면 %s가 더 맞아 보여요.' % (A, ', '.join(mine))), ko('왜 다른지 이유를 알고 시험장에 가세요.')]
    add('정답 풀이', '정답: ' + A, i1, l1)
    wrong = [o for o in q['opts'] if o['id'] not in ans]
    i2, l2 = explain(wrong, 'x', '이번엔 오답이에요. 왜 아닌지 알아야 안 속아요.')
    add('오답 풀이', '왜 %s는 아닐까요?' % ', '.join(o['id'] for o in wrong), i2, l2)
    conf = section(x, '기본 개념').split('**헷갈리는')
    i3, l3 = [], []
    if len(conf) > 1:
        r, h = table(conf[1])
        if r:
            i3.append({'k': 'table', 'at': 0, 'head': h, 'rows': r}); l3.append(ko('헷갈리는 것을 표로 비교해 볼게요.'))
            for c in r: l3.append(ko(' → '.join(x for x in c if x), say='. '.join(filter(None, (speak(v) for v in c)))))
    if more:
        i3.append({'k': 'card', 'at': len(l3), 'icon': '🔁', 'title': '한 걸음 더', 'text': ''}); l3 += more
    if l3: add('비교 정리', '헷갈리는 것끼리 비교해요', i3, l3)
    items, lines = [], [ko('마지막으로, 시험 포인트만 정리할게요.')]
    for p in q['point']:
        p = clean(re.sub(r'^[-*]\s+', '', p.strip()))
        if not speak(p): continue
        a, arrow, b = p.partition('→')
        if arrow:
            items.append({'k': 'card', 'at': len(lines), 'icon': '🎯', 'title': nobold(a), 'text': '→ ' + b.strip()})
            lines.append(ko(p, say='%s. 이렇게 나오면, %s%s.' % (speak(a), speak(b).rstrip('.'), '' if re.search('[요다]\\.?$', speak(b)) else ye(b))))
        else:
            items.append({'k': 'card', 'at': len(lines), 'icon': '🎯', 'title': '', 'text': p}); lines.append(ko(p))
    lines.append(ko('%d번 강의는 여기까지예요. 수고하셨어요! 👏' % no))
    add('시험 포인트', '🎯 이것만 기억해요', items, lines)
    return {'no': no, 'title': T, 'scenes': sc}

letters = lambda s: re.findall('[A-H]', s)

quiz, words, lectures, problems = [], {}, [], []
for x in re.split(r'(?m)^(?=## 📝 NO\. )', text)[1:]:
    head = x.split('\n')[0]
    no = int(re.search(r'NO\. (\d+)', head).group(1))
    title = re.split(r' · ', head.split('—', 1)[1])[0].strip()
    dump = re.findall('[A-H]', re.search(r'정답:\s*([A-H](?:\s*,\s*[A-H])*)', head).group(1))
    m = re.search(r'Claude 판단:\s*([A-H](?:\s*,\s*[A-H])*)', head)
    mine = re.findall('[A-H]', m.group(1)) if m else dump
    opts = []
    for c in rows(section(x, '보기별 해설')):
        k = re.sub(r'\W', '', c[0])
        t_en, _, t_ko = c[1].partition('<br>')
        opts.append({'id': k, 't': t_en, 'ko': t_ko.replace('<br>', ' '), 'why': c[-1].replace('<br>', '\n')})
    point = [l for l in section(x, '시험 포인트').split('\n') if l.strip()]
    doubt = []
    if sorted(mine) != sorted(dump):
        doubt.append('덤프 정답 %s / Claude 판단 %s' % (', '.join(dump), ', '.join(mine)))
    q = {'no': no, 'title': title, 'q': quote(section(x, '문제')), 'ko': quote(section(x, '전체 해석')),
         'opts': opts, 'ans': ''.join(dump), 'point': point, 'doubt': doubt}
    if not (q['q'] and q['ko'] and opts and all(a in [o['id'] for o in opts] for a in dump)):
        problems.append(no)
    quiz.append(q)
    lectures.append(lecture(q, x, mine))
    for c in rows(section(x, '🔤 단어')):
        if len(c) < 3:
            continue
        w = c[0].replace('*', '').strip()
        e = words.setdefault(w.lower(), {'w': w, 'p': c[1], 'm': c[2], 'nos': []})
        if no not in e['nos']:
            e['nos'].append(no)

if problems:
    sys.exit('문제 있는 번호: %s' % problems)
json.dump({'title': 'ADM', 'lectures': lectures, 'quiz': quiz, 'words': list(words.values())},
          open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('강의', len(lectures), '문제', len(quiz), '단어', len(words), 'Claude 판단이 다른 문제', sum(bool(q['doubt']) for q in quiz))
