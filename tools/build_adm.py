# ADM_study-notes.md -> ADM.json (문제·단어)
# 사용: python build_adm.py ADM_study-notes.md ADM.json
import re, json, sys
src, out = sys.argv[1], sys.argv[2]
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

quiz, words, problems = [], {}, []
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
        en, _, ko = c[1].partition('<br>')
        opts.append({'id': k, 't': en, 'ko': ko.replace('<br>', ' '), 'why': c[-1].replace('<br>', '\n')})
    point = [l for l in section(x, '시험 포인트').split('\n') if l.strip()]
    doubt = []
    if sorted(mine) != sorted(dump):
        doubt.append('덤프 정답 %s / Claude 판단 %s' % (', '.join(dump), ', '.join(mine)))
    q = {'no': no, 'title': title, 'q': quote(section(x, '문제')), 'ko': quote(section(x, '전체 해석')),
         'opts': opts, 'ans': ''.join(dump), 'point': point, 'doubt': doubt}
    if not (q['q'] and q['ko'] and opts and all(a in [o['id'] for o in opts] for a in dump)):
        problems.append(no)
    quiz.append(q)
    for c in rows(section(x, '🔤 단어')):
        if len(c) < 3:
            continue
        w = c[0].replace('*', '').strip()
        e = words.setdefault(w.lower(), {'w': w, 'p': c[1], 'm': c[2], 'nos': []})
        if no not in e['nos']:
            e['nos'].append(no)

if problems:
    sys.exit('문제 있는 번호: %s' % problems)
json.dump({'title': 'ADM', 'lectures': [], 'quiz': quiz, 'words': list(words.values())},
          open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('문제', len(quiz), '단어', len(words), 'Claude 판단이 다른 문제', sum(bool(q['doubt']) for q in quiz))
