'use strict';
/* 강의 대본(.txt) -> 강의 장면. 웹페이지와 tools/build_lectures.js 가 함께 쓴다.
   # NO. 번호 | 제목
   == 장면 이름 | 화면 제목
   - 자막 한 문장            {한글}을 붙이면 그 발음으로 읽는다: Queue{큐}
   -en English line         영어 목소리로 읽는다
   + 아이콘 제목 | 설명       다음 자막과 함께 나오는 카드
   > 글                     다음 자막과 함께 나오는 상자 (여러 줄이면 > 를 이어서)
   O A | 짧은 이유           다음 자막과 함께 동그라미   (X 는 가위표)
   "영어 문제"와 "직접 골라 보기"는 문제집에서 자동으로 만든다. "== 직접 골라 보기" 아래 자막은 마지막 안내로 쓴다. */
const LectureScript = (() => {
  const ABC = Object.fromEntries('에이 비 씨 디 이 에프 지 에이치 아이 제이 케이 엘 엠 엔 오 피 큐 알 에스 티 유 브이 더블유 엑스 와이 지'.split(' ').map((v, i) => [String.fromCharCode(65 + i), v]));
  const nob = s => String(s || '').replace(/\*\*|`/g, '').trim();
  const word = (k, D) => { if (D[k]) return D[k]; if (/[^s]s$/.test(k) && D[k.slice(0, -1)]) { const v = D[k.slice(0, -1)]; return /ts$/.test(k) && v.endsWith('트') ? v.slice(0, -1) + '츠' : v + (/(c|s|g|ch)es$/.test(k) ? '시즈' : /[kpft]s$/.test(k) ? '스' : '즈'); } return ''; };
  function speak(s, D) {
    s = nob(s).replace(/<br\s*\/?>/g, ' ').replace(/✅|⭕/g, ' 맞아요 ').replace(/❌/g, ' 아니에요 ').replace(/\s*(→|⇒|➡️?)\s*/g, ', ').replace(/\s+[=+/·]\s+/g, ', ');
    s = s.replace(/[A-Za-z0-9][A-Za-z0-9 .'&/-]*\{([^}]*)\}/g, (m, k) => k);
    s = s.replace(/\s*\([^()]*\)(?=[가-힣])/g, '').replace(/([가-힣])\s*\([A-Za-z][A-Za-z \-/&,.]*\)/g, '$1').replace(/\s*\(([^()]*)\)/g, ', $1, ');
    s = s.replace(/["“”‘’「」]/g, '').replace(/(^|[^A-Za-z])'|'(?![A-Za-z])/g, '$1').replace(/[[\]{}<>|_#~]/g, ' ').replace(/[\u{1F000}-\u{1FAFF}\u2190-\u21FF\u2300-\u23FF\u2460-\u24FF\u2500-\u27BF\u2B00-\u2BFF\uFE0F\u200D]/gu, ' ').replace(/\.{3}|…/g, ' ');
    s = s.replace(/[A-Za-z][A-Za-z'-]*(?: [A-Za-z][A-Za-z'-]*)*/g, run => {
      const w = run.split(' '), out = []; let i = 0;
      while (i < w.length) {
        let hit = 0;
        for (let n = Math.min(4, w.length - i); n; n--) { const k = w.slice(i, i + n).join(' ').toLowerCase(), v = word(k, D); if (v && !(n === 1 && /^[A-Z]$/.test(w[i]))) { out.push(v); i += n; hit = 1; break; } }
        if (hit) continue;
        const x = w[i++]; if (/^[A-Z]{1,5}$/.test(x)) out.push([...x].map(c => ABC[c]).join('')); else if (x.includes('-') && x.split('-').every(p => !p || word(p.toLowerCase(), D))) out.push(x.split('-').filter(Boolean).map(p => word(p.toLowerCase(), D)).join(' ')); else out.push(x);
      }
      return out.join(' ');
    });
    return s.replace(/\s*,\s*(,\s*)+/g, ', ').replace(/\s+([,.!?])/g, '$1').replace(/,\s*(?=[.!?])/g, '').replace(/\s+/g, ' ').replace(/^[ ,]+|[ ,]+$/g, '');
  }
  const show = s => s.replace(/\{[^}]*\}/g, '').trim();
  const ko = (s, D, wait) => { const t = show(s), v = speak(s, D), o = { t }; if (v !== t) o.say = v; if (wait) o.wait = wait; return o; };
  const en = s => { const t = nob(show(s)), v = t.replace(/\s*(~|\.{3}|…)\s*/g, ' something ').trim(), o = { t, en: true }; if (v !== t) o.say = v; return o; };
  function pairs(q, k) {
    const a = q.split('\n').filter(x => x.trim()), b = k.split('\n').filter(x => x.trim()), A = a.length === b.length ? a.map((x, i) => [x, b[i]]) : [[a.join(' '), b.join(' ')]];
    return A.flatMap(([x, y]) => { const s = x.split(/(?<=[a-z0-9)"”][.?!])\s+(?=[A-Z])/), t = y.split(/(?<=[.?!])\s+/); return s.length === t.length ? s.map((v, i) => [v, t[i]]) : [[x, y]]; });
  }
  const question = (q, D) => { const items = [], lines = []; for (const [a, b] of pairs(q.q, q.ko)) { items.push({ k: 'en', at: lines.length, text: a }); lines.push(en(a), ko(b, D)); } return { name: '영어 문제', title: '문제를 한 문장씩 읽어요', items, lines }; };
  function choose(q, D, title, hint) {
    const n = (q.ans.match(/[A-H]/g) || []).length, N = ['', '하나를', '두 개를', '세 개를', '네 개를'][n] || n + '개를', items = [], lines = [];
    for (const o of q.opts) { items.push({ k: 'opt', at: lines.length, id: o.id, text: o.t, ko: o.ko }); const e = en(o.t); lines.push({ t: `${o.id}. ${e.t}`, say: `${o.id}. ${e.say || e.t}`, en: true }, { ...ko(o.ko, D), t: `${o.id}. ${nob(o.ko)}`, say: speak(o.ko, D) }); }
    const h = hint.length ? hint : [`잠깐 시간을 드릴게요. ${N} 골라 보세요!`]; h.forEach((x, i) => lines.push(ko(x, D, i === h.length - 1 ? 8000 : 0)));
    return { name: '직접 골라 보기', title: title || `정답 ${N} 골라 보세요`, items, lines };
  }
  function parse(text, quiz, D) {
    const out = [], bad = [];
    for (const part of text.replace(/\r/g, '').split(/^(?=# NO\. )/m).filter(x => /^# NO/.test(x))) {
      const m = part.match(/^# NO\. (\d+)\s*\|\s*(.*)/), no = m && +m[1], q = quiz.find(x => x.no === no);
      if (!q) { bad.push(`${no || part.slice(0, 20)}번: 문제집에 없는 번호예요`); continue; }
      const err = t => bad.push(`${no}번: ${t}`), scenes = []; let chose = false;
      for (const sp of part.split(/^(?=== )/m).slice(1)) {
        const [head, ...rows] = sp.split('\n'), [name, title] = head.slice(3).split('|').map(x => x.trim()), items = [], lines = []; let hold = [];
        for (const r of rows) {
          const l = r.trim(); let x;
          if (!l) continue;
          if (l.startsWith('-en ')) { lines.push(en(l.slice(4))); hold = []; }
          else if (l.startsWith('- ')) { lines.push(ko(l.slice(2), D)); hold = []; }
          else if (l.startsWith('+ ')) { const [a, ...b] = l.slice(2).split('|').map(y => y.trim()), i = a.indexOf(' '); items.push({ k: 'card', at: lines.length, icon: i < 0 ? '📌' : a.slice(0, i), title: show(i < 0 ? a : a.slice(i + 1)), text: show(b.join(' | ')) }); }
          else if (l.startsWith('>')) { const t = r.replace(/^\s*>\s?/, ''); if (hold.length) hold[0].text += '\n' + t; else { const b = { k: 'box', at: lines.length, text: t }; items.push(b); hold = [b]; } }
          else if ((x = l.match(/^([OX]) ([A-H])\s*(?:\|\s*(.*))?$/))) { const o = q.opts.find(y => y.id === x[2]); if (!o) { err(x[2] + ' 보기가 없어요'); continue; } items.push({ k: 'opt', at: 0, id: o.id, text: o.t, sub: show(x[3] || ''), mark: x[1].toLowerCase(), markAt: lines.length }); }
          else err(`읽을 수 없는 줄: ${l.slice(0, 40)}`);
        }
        if (name === '직접 골라 보기') { scenes.push(choose(q, D, title, rows.filter(r => r.startsWith('- ')).map(r => r.slice(2)))); chose = true; continue; }
        if (name === '영어 문제') { scenes.push(question(q, D)); continue; }
        if (!lines.length) { err(`"${name}"에 자막이 없어요`); continue; }
        for (const i of items) { i.at = Math.min(i.at, lines.length - 1); if (i.markAt !== undefined) i.markAt = Math.min(i.markAt, lines.length - 1); }
        scenes.push({ name, title: title || name, items, lines });
      }
      if (!scenes.some(s => s.name === '영어 문제')) scenes.splice(1, 0, question(q, D));
      if (!chose) { const i = scenes.findIndex(s => s.name === '정답 풀이'); scenes.splice(i < 0 ? scenes.length : i, 0, choose(q, D, '', [])); }
      const O = scenes.flatMap(s => s.items).filter(i => i.k === 'opt' && i.mark), pick = k => [...new Set(O.filter(i => i.mark === k).map(i => i.id))].sort().join('');
      const ans = [...new Set(q.ans.match(/[A-H]/g))].sort().join('');
      if (pick('o') !== ans) err(`대본 정답(${pick('o')})이 문제집 정답(${ans})과 달라요`);
      const rest = q.opts.map(o => o.id).filter(i => !ans.includes(i)).join(''); if (pick('x') !== rest) err(`오답 풀이에 빠진 보기가 있어요 (${pick('x')} / ${rest})`);
      out.push({ no, title: m[2].trim(), scenes });
    }
    return { lectures: out, bad };
  }
  return { parse, speak };
})();
if (typeof module !== 'undefined') module.exports = LectureScript;
