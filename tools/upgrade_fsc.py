# FSC.json 강의의 선택지를 줄이지 않은 원문으로 바꾸고, 보기마다 영어 -> 해석 순서로 읽게 한다. (여러 번 돌려도 같다)
# 영어 원문에 남은 스캔 오타는 노트에서 바로잡은 문장으로 바꾼다.
# 사용: python upgrade_fsc.py 원본FSC.json 결과FSC.json 노트FSC.md
import re, json, sys, os
src, out, note = sys.argv[1:4]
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


d = json.load(open(src, encoding='utf-8')); Q = {q['no']: q for q in d['quiz']}; fixed = 0; typo = 0
N = {int(re.search(r'\d+', x).group()): x for x in re.split(r'(?m)^(?=## 📝 NO)', open(note, encoding='utf-8-sig').read().replace('\r\n', '\n'))[1:]}
for q in d['quiz']:
    x = N[q['no']]; rows = {m[0]: m[1] for m in re.findall(r'(?m)^\| \*\*([A-H])\*\* \| (.*?)<br>', x)}
    ko = {m[0]: m[1] for m in re.findall(r'(?m)^\| \*\*([A-H])\*\* \| .*?<br>(.*?) \|', x)}
    for o in q['opts']:
        if o['id'] in rows and nobold(rows[o['id']]) != nobold(o['t']): o['t'] = nobold(rows[o['id']]); typo += 1
        if 'Aclion' in o['ko']: o['ko'] = ko[o['id']]
    q['q'] = q['q'].replace(' 55m 058 ', ' ').replace('summaries are available?', 'summaries available?')
for l in d['lectures']:
    O = {o['id']: o for o in Q[l['no']]['opts']}
    for s in l['scenes']:
        for i in s['items']:
            if i['k'] == 'opt':
                fixed += nobold(i['text']) != nobold(O[i['id']]['t']); i['text'] = O[i['id']]['t']
        if s['name'] != '직접 골라 보기': continue
        last = s['lines'][-1]; first = s['lines'][0]; items, lines = [], []
        if not re.match(r'^[A-H][,.] ', first['t']) and first is not last: lines.append(first)
        for o in O.values():
            items.append({'k': 'opt', 'at': len(lines), 'id': o['id'], 'text': o['t'], 'ko': o['ko']})
            t = nobold(clean(o['t'])); k = nobold(clean(o['ko']))
            lines += [{'t': o['id'] + '. ' + t, 'say': o['id'] + '. ' + t, 'en': True}, {'t': o['id'] + '. ' + k, 'say': speak(k)}]
        lines.append(last); s['items'] = items + [i for i in s['items'] if i['k'] != 'opt' and i.update(at=len(lines) - 1) is None]; s['lines'] = lines
json.dump(d, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('강의', len(d['lectures']), '원문으로 되돌린 선택지', fixed, '오타를 고친 보기', typo)
