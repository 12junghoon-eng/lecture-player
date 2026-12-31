# 과목 .json 에 단어 정보(품사, 문제 속 형태, 원형, 빈도)를 넣는다. 필요: pip install spacy + en_core_web_sm
# 사용: python build_vocab.py FSC 과목.json 단어장.md   /   python build_vocab.py ADM 과목.json ADM노트.md
import re,json,collections,spacy,sys
NAME,JSON_,SRC=sys.argv[1:4]
nlp=spacy.load('en_core_web_sm')
J=lambda f:json.load(open(f,encoding='utf-8'))
C={NAME:J(JSON_)}
def fsc():
    t=open(SRC,encoding='utf-8').read(); out=[]
    for p in re.split(r'(?m)^## (?=NO)',t)[1:]:
        n=int(re.search(r'\d+',p).group())
        for l in p.split('\n'):
            if l.startswith('| ') and not l.startswith('| 구분'):
                c=[x.strip() for x in l.strip().strip('|').split('|')]
                if len(c)==3: c=['🔤']+c
                if len(c)>=3 and re.search('[A-Za-z]',c[0]) and c[0]!='단어': c=['🔤']+c
                if len(c)<4 or not re.search('[A-Za-z]',c[1]): print('skip',n,l); continue
                out.append((n,c[1].replace('**',''),c[2],c[3],'☁' in c[0]))
    return out
def adm():
    t=open(SRC,encoding='utf-8').read(); out=[]
    for x in re.split(r'(?m)^(?=## 📝 NO\. )',t)[1:]:
        n=int(re.search(r'NO\. (\d+)',x).group(1)); con=re.search(r'(?ms)^### 📚.*?(?=^### )',x).group(0); terms={re.sub(r'\s*\(.*','',m).lower() for m in re.findall(r'(?m)^\| \*\*(.+?)\*\*',con)}
        for l in re.search(r'(?ms)^### 🔤[^\n]*\n(.*?)(?=^### |\Z)',x).group(1).split('\n'):
            if l.startswith('|') and not re.match(r'\| (단어|-)|\|-',l):
                c=[y.strip() for y in l.strip().strip('|').split('|')]; w=c[0].replace('*','')
                out.append((n,w,c[1],c[2],w.lower() in terms or bool(re.match(r'[A-Z]',w) and re.search(r'[a-z ]',w))))
    return out
E={NAME:adm() if '🎯' in open(SRC,encoding='utf-8').read() else fsc()}
def toks(doc): return [t for t in doc if re.search(r'\w',t.text)]
def keys(t):
    a=t.text.lower(); k={a,t.lemma_.lower()}
    if a.endswith('ies') and len(a)>4:k.add(a[:-3]+'y')
    if a.endswith('s') and len(a)>3 and not a.endswith('ss'):k|={a[:-1]};
    if a.endswith('es') and len(a)>4:k.add(a[:-2])
    return k
prep=lambda s:re.sub(r'\s+',' ',re.sub(r'\*\*','',s).replace('’',"'").replace('-',' ').replace('/',' '))
docs={}
for c,d in C.items():
    docs[c]={q['no']:[toks(nlp(prep(s))) for s in q['q'].split('\n')+[o['t'] for o in q['opts']]] for q in d['quiz']}
K={c:{n:[[keys(t) for t in s] for s in S] for n,S in D.items()} for c,D in docs.items()}
GAP={'a','b','~','~ing','-ing','ing'}
cache={}
def pats(w):
    if w in cache: return cache[w]
    alts=[re.sub(r'\(.*?\)','',w)]+re.findall(r'\(([A-Z][^)]*)\)',w); alts=[x for a in alts for x in re.split(r'\s*[/↔=]\s*',a)]+[re.sub(r'\([^)]*\)|[/↔=].*','',w)]
    out=[]
    for a in alts:
        a=re.sub(r'[가-힣]+|\+',' ~ ',a); a=re.sub(r"(?<!\w)[~-]\s*ing\b",' ~ ',a); parts=[]
        for x in re.sub(r'\b[AB]\b',' ~ ',a).split('~'):
            x=x.strip(' .,:')
            if x: parts.append([keys(t) for t in toks(nlp(prep(x)))])
        parts=[p for p in parts if p]
        if parts and parts not in out: out.append(parts)
    cache[w]=out; return out
def find(w,S,fr=False):
    for P in (pats(w)[:1] if fr and re.search('[/↔]',w) else pats(w)):
        for si,s in enumerate(S):
            for i in range(len(s)):
                j=i; ok=True; spans=[]
                for pi,p in enumerate(P):
                    hit=None
                    for g in range(0,9 if pi else 1):
                        if j+g+len(p)<=len(s) and all(p[k]&s[j+g+k] for k in range(len(p))): hit=j+g; break
                    if hit is None: ok=False;break
                    spans.append((hit,hit+len(p))); j=hit+len(p)
                if ok: return si,spans
    return None
def surface(c,n,r):
    si,sp=r; s=docs[c][n][si]
    txt=lambda a,b: s[a].doc[s[a].i:s[b-1].i+1].text
    if sp[-1][1]-sp[0][0]<=sum(b-a for a,b in sp)+4: return txt(sp[0][0],sp[-1][1])
    return ' … '.join(txt(a,b) for a,b in sp)
M={'NOUN':'명사','PROPN':'명사','VERB':'동사','AUX':'동사','ADJ':'형용사','ADV':'부사','ADP':'전치사','SCONJ':'접속사','CCONJ':'접속사','PRON':'대명사','DET':'한정사','NUM':'수사'}
def guess(r):
    w=re.sub(r'\(.*?\)','',r['w']).strip(); m=re.sub(r'\(.*?\)|~','',r['m']); m=re.split(r'[,/;(]|\s=',m)[0].strip(' .').replace('**','')
    multi=bool(re.search(r'[ ~]',w)) and not re.search('[/↔]',w)
    if multi:
        if re.search(r'다$',m) or re.search(r'~|\b[AB]\b',w) or r['tag'] in('ADP','SCONJ','ADV','CCONJ','DET','PRON') and not r['sf']: return '숙어'
        return '명사구'
    if '동사' in r['w']: return '동사'
    if re.search(r'(하게|히|으로|로|상|적으로|이미|마다|내내)$',m) and r['tag'] in('ADV',''): return '부사'
    if re.search(r'다$',m): return '형용사' if r['tag']=='ADJ' and not re.search('(하|되|시키)다$',m) else '동사'
    if re.search(r'(한|적인|의|는|된|될|있는|없는|던|인|운|른|은)$',m) and r['tag'] in ('ADJ','VERB',''): return '형용사'
    if re.search(r'(기|음|것|함)$',m): return '명사'
    return M.get(r['tag'],'명사')
L=nlp.get_pipe('lemmatizer')
S=lambda s:set(s.split())
ADJ=S('''actionable annual ascending charitable commercial compact company-wide core customer-centric decimal default dependent eastern end-to-end enhanced follow-up general global industry-specific institutional intelligent language-related legacy manual mass mobile multi-select multiple need-based neighboring organization-wide out-of-the-box outbound overwhelming parent pre-determined prebuilt primary private public qualified recurring reciprocal regular restricted retail rush savings-oriented self-serve solar standard static time-consuming unique unlisted unrated approved custom view-only back-end guided filtered expected predefined prefilled hidden missing customized read-only pending templated negative one-size-fits-all unable once-in-a-lifetime''')
NOUN=S('''underwriting callout concern construct delay engineering events feature feed filter forecasting layout lead login networking onboarding posting range reporting setting token applicant autocomplete average backup discount hierarchy limit lookup pane picklist referral reseller viewer minimum two-thirds''')
OV={**{w:'형용사' for w in ADJ},**{w:'명사' for w in NOUN},**dict.fromkeys(S('conducting implementing importing editing refresh select split using'),'동사'),**dict.fromkeys(S('every both'),'한정사'),**dict.fromkeys(S('assuming whenever'),'접속사'),**dict.fromkeys(S('including regarding'),'전치사')}
PH={'inside sales':'명사구'}
TAIL=re.compile(r'\b(to|with|of|by|on|from|as|in|than|him)$|^(across|from|at|such|as) ')
def pos(r):
    w=r['w']; k=w.lower(); m=re.sub(r'\*|~','',r['m']).split(',')[0]
    if w in PH: return PH[w]
    if re.search(r'[/↔]',w): return {'Opt-in / Opt-out':'명사','Public Read/Write':'명사구'}.get(w,guess(r) if not r['sf'] else '명사')
    if ' ' not in re.sub(r'\s*\(.*?\)','',w):
        if r['sf'] and w[:1].isupper(): return '명사'
        if '동사' in w or '동사' in r['m'][:6]: return '동사'
        if k=='following': return '전치사' if m.strip().startswith('다음에') else '형용사'
        if re.search(r'다$',re.sub(r'\(.*?\)','',m).strip()) and k not in ADJ: return '동사'
        if k in OV: return OV[k]
        if re.search(r'의$',m.strip()): return '형용사'
    g=guess(r)
    return '숙어' if g=='명사구' and not r['sf'] and TAIL.search(w) and w not in('job to be done',) else g
def vlem(x):
    t=nlp(x)[0]; t.pos_='VERB'; t.set_morph('VerbForm=Part'); return L.rule_lemmatize(t)[0]
FIX=dict(approved='approve',autolaunched='autolaunch',bring='bring',embed='embed',embedded='embed',pending='pend',proceed='proceed',speed='speed',unassigned='unassign',unauthorized='authorize',unrated='rate',unlisted='list',upcoming='upcoming',prefilled='prefill',preassembled='assemble',overwhelming='overwhelm',templated='template')
FIX['pre-configured']='configure';FIX['pre-determined']='determine';FIX['re-open']='re-open';FIX['pre-defined']='define'
SAME=S('access address process progress express bypass business loss mass miss pass focus status previous copious various series analytics statistics need-based savings-oriented time-consuming language-related two-thirds pending upcoming neighboring existing-org has access series dress discuss assess less across')
def base(r,p):
    w=re.sub(r'\s*\(동사\)','',r['w'])
    if r['sf'] and w[:1].isupper() or re.search(r'[/↔(]',w): return w
    h,_,rest=w.partition(' ')
    if p=='명사구' or (p=='숙어' and not re.search('다$',re.sub(r'\(.*?\)','',r['m']).split(',')[0].strip())): return w
    if h.lower() in SAME or p=='숙어' and h in('based','such','following'): return 'have '+rest if h=='has' else w
    if p in('동사','형용사','숙어') and re.search(r'(ed|ing|ies|es|s|wn|en)$',h) and h not in('process','access','address','miss','pass'): return FIX.get(h,vlem(h))+(' '+rest if rest else '')
    if p=='명사' and re.search(r's$',h) and not rest: t=nlp(h)[0]; t.pos_='NOUN'; t.set_morph('Number=Plur'); return L.rule_lemmatize(t)[0]
    return w

d=C[NAME]; allw={}; out={}; F={}
def star(n): return 3 if n>=20 else 2 if n>=10 else 1 if n>=5 else 0
for n,w,p,m,sf in E[NAME]:
    if w not in F: F[w]=[k for k,S_ in K[NAME].items() if find(w,S_,True)]
    r=find(w,K[NAME][n]); f=surface(NAME,n,r) if r else ''; t=docs[NAME][n][r[0]][r[1][0][0]] if r else None
    if f and ' … ' not in f:
        q=next(x for x in d['quiz'] if x['no']==n); T=' '.join([q['q']]+[x['t'] for x in q['opts']]).replace('**','').replace('’',"'")
        g_=re.search(r'\b'+r"[\s\-/]+".join(map(re.escape,f.split()))+r'\b',T,re.I); f=re.sub(r'\s+',' ',g_.group(0)) if g_ else f
    row=dict(no=n,w=w,p=p,m=m,sf=sf,f=f,tag=t.pos_ if t is not None else '')
    ps=pos(row); o={'w':w,'p':p,'m':m,'pos':ps,'n':len(F[w])}
    b_=base(row,ps)
    if b_!=re.sub(r'\s*\(동사\)','',w): o['b']=b_
    if f: o['f']=f
    if sf: o['sf']=1
    if w not in {x['w'] for x in out.setdefault(str(n),[])}: out[str(n)].append(o)
    a=allw.setdefault(w,{**{k:v for k,v in o.items() if k!='f'},'nos':[]})
    if n not in a['nos']: a['nos'].append(n)
have={w['w'] for w in d['words']}
d['words']=[{**w,**{k:v for k,v in allw.get(w['w'],{}).items() if k in('pos','n','b','sf')},**({'nos':allw[w['w']]['nos'] or w['nos']} if w['w'] in allw else {})} for w in d['words']]+[v for w,v in allw.items() if w not in have]
d['vocab']=out
json.dump(d,open(JSON_,'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
print(NAME,'문제',len(out),'줄',sum(map(len,out.values())),'단어',len(d['words']),'새로 추가',[w for w in allw if w not in have][:20],'품사 없음',[w['w'] for w in d['words'] if 'pos' not in w][:20])
