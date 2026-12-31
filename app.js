'use strict';
/* 공부방: 강의 · 문제 · 단어. 데이터는 비공개 레포 lecture-data 에서만 읽고 쓴다. */
const OWNER = '12junghoon-eng', REPO = 'lecture-data', MAIL = '12junghoon@gmail.com';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = s => esc(s).replace(/&lt;br\s*\/?&gt;/g, '<br>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([\s\S]+?)\*\*/g, '<b>$1</b>');
const plain = s => String(s ?? '').replace(/<br\s*\/?>/g, ' ').replace(/[*`]/g, '');
const letters = s => String(s).match(/[A-H]/g) || [];
const clock = s => { s = Math.max(0, Math.round(s)); const h = s / 3600 | 0, m = (s % 3600) / 60 | 0, p = n => String(n).padStart(2, '0'); return h ? `${h}:${p(m)}:${p(s % 60)}` : `${p(m)}:${p(s % 60)}`; };
const korTime = s => { const h = s / 3600 | 0, m = (s % 3600) / 60 | 0, x = s % 60; return (h ? h + '시간 ' : '') + (m ? m + '분 ' : '') + (x || !(h || m) ? x + '초' : ''); };
const now = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 */ } },
};
let toastT;
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), 2600); }

/* ===== 상태 ===== */
let courses = store.get('courses', []), courseId = store.get('course', ''), data = null, notes = null;
let view = 'home', progress = store.get('progress', { courses: {} });
let VAULT = store.get('vault', null), locked = !!VAULT, token = '', syncMsg = '';
const opt = Object.assign({ rate: 1, qrate: 1, cap: true, auto: true, theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', tools: true, inline: false, full: false, typing: false, scope: 'both', ttsAuto: false, voKo: '', voEn: '' }, store.get('opt', {}));
const saveOpt = () => store.set('opt', opt);
document.documentElement.dataset.theme = opt.theme;

/* ===== 데이터 보관 (IndexedDB) ===== */
const memory = {};
function idb(mode, fn) {
  return new Promise((ok, no) => {
    const o = indexedDB.open('studyroom', 1);
    o.onupgradeneeded = () => o.result.createObjectStore('c');
    o.onerror = () => no(o.error);
    o.onsuccess = () => { const t = o.result.transaction('c', mode), r = fn(t.objectStore('c')); t.oncomplete = () => { ok(r.result); o.result.close(); }; t.onerror = () => no(t.error); };
  });
}
async function put(k, v) { memory[k] = v; try { await idb('readwrite', s => s.put(v, k)); } catch { /* 메모리만 */ } }
async function take(k) { if (k in memory) return memory[k]; try { return memory[k] = await idb('readonly', s => s.get(k)); } catch { return undefined; } }

async function saveCourse(id, json) {
  if (!json || !Array.isArray(json.quiz)) throw new Error(id + ': 과목 파일 형식이 아니에요.');
  json.lectures ||= []; json.words ||= [];
  await put(id, json);
  if (!courses.includes(id)) { courses.push(id); courses.sort((a, b) => (b === 'FSC') - (a === 'FSC') || a.localeCompare(b)); store.set('courses', courses); }
}
async function openCourse(id) {
  halt(); player = null; run = null;
  courseId = id; store.set('course', id);
  data = await take(id) || null; wf = newWf();
  const n = await take('note:' + id); notes = n ? splitNotes(n) : null;
  render();
}

/* ===== 노트 .md / 문제집 .md 읽기 ===== */
function splitNotes(t) {
  const out = {};
  for (const x of t.replace(/\r\n/g, '\n').split(/^(?=## 📝 NO\. \d+)/m).filter(x => /^## 📝 NO/.test(x))) {
    const no = +x.match(/NO\. (\d+)/)[1], sec = [];
    for (const p of x.replace(/<a id=[^>]*><\/a>/g, '').split(/^(?=### )/m).slice(1)) { const i = p.indexOf('\n'); sec.push({ h: p.slice(4, i).trim(), b: p.slice(i + 1).replace(/^---\s*$/gm, '').trim() }); }
    sec.title = (x.split('\n')[0].split('—')[1] || '').split(' · ')[0].trim(); out[no] = sec;
  }
  return out;
}
function parseQuizMd(t) {
  const quiz = [];
  for (const x of t.replace(/\r\n/g, '\n').split(/^(?=## .*NO\.?\s*\d+)/m).filter(x => /^## .*NO/.test(x))) {
    const no = +x.match(/NO\.?\s*(\d+)/)[1], [front, ...rest] = x.split(/<details>/), back = rest.join('');
    const list = s => [...s.matchAll(/^\s*-\s*\*\*([A-H])\.\*\*\s*(.*)$/gm)].map(m => [m[1], m[2].trim()]);
    const en = list(front), kor = Object.fromEntries(list(back.split('</details>')[0]));
    const q = front.split('\n').slice(1).filter(l => !/^###|^\s*-\s*\*\*[A-H]\.\*\*|^---/.test(l)).join('\n').trim();
    const ans = letters((back.match(/정답\s*:\**\s*([^\n]*)/) || [, ''])[1]).join('');
    const kq = (back.split('</details>')[0].match(/^\*\*(.+?)\*\*\s*$/ms) || [, ''])[1];
    const word = (x.split('</details>')[1] || '').replace(/^###.*$/m, '').replace(/^---\s*$/gm, '').trim();
    if (q && en.length && ans) quiz.push({ no, title: '', q: plain(q), ko: kq, opts: en.map(([id, s]) => ({ id, t: s, ko: kor[id] || '', why: '' })), ans, point: word ? word.split('\n') : [], doubt: [] });
  }
  return quiz;
}
/* 노트용 간단 마크다운 */
function mdBlock(t) {
  let h = '', list = false, m; const L = t.split('\n');
  const end = () => { if (list) { h += '</ul>'; list = false; } };
  const line = s => md(s).replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    if (l.startsWith('```')) { end(); const b = []; while (++i < L.length && !L[i].startsWith('```')) b.push(L[i]); h += `<pre>${esc(b.join('\n'))}</pre>`; }
    else if (l.startsWith('|')) {
      end(); const r = []; while (i < L.length && L[i].startsWith('|')) r.push(L[i++]); i--;
      const c = s => s.trim().replace(/^\||\|$/g, '').split('|').map(x => line(x.trim()));
      h += `<div class="tw"><table><tr>${c(r[0]).map(x => `<th>${x}</th>`).join('')}</tr>${r.slice(2).map(s => `<tr>${c(s).map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</table></div>`;
    }
    else if (l.startsWith('>')) { end(); const b = []; while (i < L.length && L[i].startsWith('>')) b.push(line(L[i++].replace(/^>\s?/, ''))); i--; h += `<blockquote>${b.join('<br>')}</blockquote>`; }
    else if ((m = l.match(/^\s*(?:[-*]|\d+\.)\s+(.*)$/))) { if (!list) { h += '<ul>'; list = true; } h += `<li>${line(m[1])}</li>`; }
    else if (/^#{4,6} /.test(l)) { end(); h += `<p><b>${line(l.replace(/^#+ /, ''))}</b></p>`; }
    else if (l.trim() && !/^-{3,}$/.test(l.trim())) { end(); h += `<p>${line(l)}</p>`; }
  }
  end(); return h;
}

/* ===== 진도 ===== */
function P(id = courseId) { const p = progress.courses[id] ||= {}; p.bookmarks ||= []; p.heard ||= []; p.quiz ||= {}; p.words ||= {}; p.pos ||= {}; p.memo ||= {}; p.history ||= []; return p; }
let pushT = 0;
function saveProgress() { progress.updated = Date.now(); store.set('progress', progress); if (token) { clearTimeout(pushT); pushT = setTimeout(pushProgress, 5000); } }
function merge(a, b) {
  const out = { courses: {}, updated: Math.max(a.updated || 0, b.updated || 0) };
  for (const id of new Set([...Object.keys(a.courses || {}), ...Object.keys(b.courses || {})])) {
    const x = a.courses?.[id] || {}, y = b.courses?.[id] || {}, bn = (b.updated || 0) > (a.updated || 0), n = bn ? y : x, o = bn ? x : y;
    const quiz = { ...x.quiz }; for (const [k, v] of Object.entries(y.quiz || {})) if (!quiz[k] || v.at > quiz[k].at) quiz[k] = v;
    const hist = new Map(); for (const r of [...(x.history || []), ...(y.history || [])]) hist.set([r.date, r.mode, r.score].join('|'), r);
    out.courses[id] = { ...o, ...n, bookmarks: n.bookmarks || o.bookmarks || [], heard: [...new Set([...(x.heard || []), ...(y.heard || [])])], quiz,
      words: { ...o.words, ...n.words }, pos: { ...o.pos, ...n.pos }, memo: { ...o.memo, ...n.memo }, history: [...hist.values()].sort((p, q) => p.date < q.date ? -1 : 1) };
  }
  return out;
}

/* ===== GitHub ===== */
async function gh(path, o = {}) {
  const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}`, { method: o.method, body: o.body, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, Accept: o.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' } });
  if (!r.ok) throw Object.assign(new Error(r.status === 401 ? '토큰이 만료됐거나 틀렸어요' : r.status === 404 ? '레포나 파일을 찾지 못했어요' : 'GitHub 오류 ' + r.status), { status: r.status });
  return o.raw ? r.text() : r.json();
}
const b64 = s => { const b = new TextEncoder().encode(s); let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(t); };
async function remoteProgress() {
  try { const root = await gh(''), f = root.find(x => x.name === 'progress.json'); if (!f) return { json: { courses: {} } }; return { sha: f.sha, json: JSON.parse(await gh('progress.json', { raw: true })) }; }
  catch (e) { if (e.status === 404) return { json: { courses: {} } }; throw e; }
}
function setSync(t) { syncMsg = t; const e = $('#sync'); if (e) e.textContent = t; }
async function pushProgress() {
  clearTimeout(pushT); setSync('저장 중');
  try {
    const r = await remoteProgress(); progress = merge(r.json, progress); store.set('progress', progress);
    const who = { name: OWNER, email: MAIL };
    await gh('progress.json', { method: 'PUT', body: JSON.stringify({ message: 'progress', sha: r.sha, content: b64(JSON.stringify(progress, null, 1)), author: who, committer: who }) });
    setSync('저장됨');
  } catch (e) { setSync('저장 실패: ' + e.message); }
}
async function pullGitHub() {
  setSync('불러오는 중');
  const sha = store.get('sha', {}), dir = async (d, ext) => { try { return (await gh(d)).filter(f => f.name.endsWith(ext)); } catch (e) { if (e.status === 404 && d === 'notes') return []; throw e; } };
  const [cs, ns, rp] = await Promise.all([dir('courses', '.json'), dir('notes', '.md'), remoteProgress()]);
  for (const f of cs) { const id = f.name.slice(0, -5); if (sha[f.path] === f.sha && await take(id)) continue; await saveCourse(id, JSON.parse(await gh('courses/' + encodeURIComponent(f.name), { raw: true }))); sha[f.path] = f.sha; store.set('sha', sha); }
  for (const f of ns) { const id = 'note:' + f.name.slice(0, -3); if (sha[f.path] === f.sha && await take(id)) continue; await put(id, await gh('notes/' + encodeURIComponent(f.name), { raw: true })); sha[f.path] = f.sha; store.set('sha', sha); }
  progress = merge(rp.json, progress); store.set('progress', progress); setSync('최신 상태');
}

/* ===== 비밀번호 4자리 (암호화한 토큰은 이 기기에만) ===== */
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), enc64 = u => btoa(String.fromCharCode(...u));
async function pinKey(pin, salt, use) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
}
async function lockToken(t, pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const d = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await pinKey(pin, salt, 'encrypt'), new TextEncoder().encode(t)));
  VAULT = { salt: enc64(salt), iv: enc64(iv), data: enc64(d) }; store.set('vault', VAULT); store.set('fails', 0);
}
async function unlock(pin) { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(VAULT.iv) }, await pinKey(pin, bytes(VAULT.salt), 'decrypt'), bytes(VAULT.data))); }
const session = { get() { try { return sessionStorage.getItem('t') || ''; } catch { return ''; } }, set(v) { try { v ? sessionStorage.setItem('t', v) : sessionStorage.removeItem('t'); } catch { /* 없음 */ } } };
function forget() { store.set('vault', null); store.set('fails', 0); session.set(''); location.reload(); }
async function enter(t) {
  token = t; locked = false;
  await openCourse(courses.includes(courseId) ? courseId : courses[0] || '');
  const before = courseId;
  try { await pullGitHub(); if (view === 'home' && !player && !run) { delete memory[before]; await openCourse(courses.includes(before) ? before : courses[0]); } } catch (e) { setSync('동기화 실패: ' + e.message); if (!data) render(); }
}

/* ===== 음성 ===== */
const synth = window.speechSynthesis;
let gen = 0, timer = 0;
const voices = l => (synth ? synth.getVoices() : []).filter(v => v.lang.replace('_', '-').toLowerCase().startsWith(l));
function pickVoice(en) {
  const all = voices(en ? 'en' : 'ko'), want = en ? opt.voEn : opt.voKo;
  return all.find(v => v.name === want) || all.find(v => /natural|neural/i.test(v.name) && (!en || /US/.test(v.lang))) || all.find(v => /google|siri|premium|enhanced|yuna/i.test(v.name) && (!en || /US/.test(v.lang))) || all.find(v => !en || /US/.test(v.lang)) || all[0];
}
function halt() { gen++; clearTimeout(timer); if (synth) synth.cancel(); if (player) player.playing = false; }
const estimate = (t, en, rate) => (500 + plain(t).length * (en ? 68 : 145)) / rate;
function speak(text, en, done, rate = opt.rate, mute = false) {
  const my = ++gen; clearTimeout(timer); if (synth) synth.cancel();
  text = plain(text); let over = false;
  const fin = () => { if (!over && my === gen) { over = true; clearTimeout(timer); done && done(); } };
  const est = estimate(text, en, rate);
  if (mute || !synth || !text.trim()) { timer = setTimeout(fin, text.trim() ? est : 0); return; }
  const u = new SpeechSynthesisUtterance(text), v = pickVoice(en);
  u.lang = v ? v.lang : en ? 'en-US' : 'ko-KR'; if (v) u.voice = v; u.rate = rate; u.onend = fin; u.onerror = fin;
  synth.speak(u);
  const watch = () => { if (my !== gen) return; synth.speaking || synth.pending ? timer = setTimeout(watch, 400) : fin(); };
  timer = setTimeout(watch, est);
}
/* 긴 글은 문장으로 나눠 읽는다 */
function readAll(parts, done) { const q = parts.flatMap(p => plain(p.t).split(/(?<=[.?!])\s+|\n+/).filter(s => s.trim()).map(t => ({ t, en: p.en }))); let i = 0; const go = () => i < q.length ? speak(q[i].t, q[i++].en, () => { timer = setTimeout(go, 120); }, opt.qrate) : done && done(); go(); }

/* ===== 🎧 강의 ===== */
let player = null, wake = null, sideTab = 'toc', lecFilter = 'all', lecFind = '';
const lec = () => data.lectures.find(l => l.no === player.no);
const lineMs = l => estimate(l.say || l.t, l.en, 1) + (l.wait || 250);
const lecMs = l => l._ms ||= l.scenes.reduce((a, s) => a + s.lines.reduce((b, x) => b + lineMs(x), 0), 0);
function passed(l, sc, li) { let t = 0; for (let i = 0; i < l.scenes.length; i++) for (let j = 0; j < l.scenes[i].lines.length; j++) { if (i === sc && j === li) return t; t += lineMs(l.scenes[i].lines[j]); } return t; }
const pct = l => { const p = P(), x = p.pos[l.no]; return p.heard.includes(l.no) && !x ? 100 : x ? Math.round(x[2] || 0) : 0; };

function lectureList() {
  if (!data.lectures.length) return '<div class="panel narrow">이 과목에는 강의가 없어요. 문제와 단어는 쓸 수 있어요.</div>';
  const p = P(), f = lecFind.trim().toLowerCase();
  const ok = l => (lecFilter === 'all' || (lecFilter === 'todo' && !p.heard.includes(l.no)) || (lecFilter === 'done' && p.heard.includes(l.no)) || (lecFilter === 'mark' && p.bookmarks.includes(l.no))) && (!f || String(l.no) === f || l.title.toLowerCase().includes(f));
  const list = data.lectures.filter(ok);
  return `<div class="narrow stack"><div class="row"><h1 class="grow">강의 ${data.lectures.length}개</h1><span class="sub">${p.heard.length}개 들음</span><form class="row gono" data-go><label class="sub" for="goNo">번호</label><input class="field" type="number" id="goNo" inputmode="numeric" min="1" placeholder="예: 25"><button class="btn">바로 가기</button></form></div>
    <div class="row">${[['all', '전체'], ['todo', '안 들은 강의'], ['done', '들은 강의'], ['mark', '★ 북마크']].map(([k, n]) => `<button class="btn ${lecFilter === k ? 'on' : ''}" data-a="lecFilter" data-n="${k}">${n}</button>`).join('')}
      <input class="field grow" id="lecFind" placeholder="제목으로 찾기" value="${esc(lecFind)}" aria-label="강의 찾기"></div>
    <div class="panel" style="padding:6px 12px">${list.map(lecRow).join('') || '<p style="padding:16px">조건에 맞는 강의가 없어요.</p>'}</div></div>`;
}
function lecRow(l) {
  const p = P(), n = pct(l), done = p.heard.includes(l.no);
  return `<button class="lec ${done ? 'done' : ''} ${player?.no === l.no ? 'now' : ''}" data-a="open" data-n="${l.no}"><span class="no">${l.no}</span>
    <span><span>${esc(l.title)}</span>${n && n < 100 ? `<span class="meter" style="display:block"><i style="width:${n}%"></i></span>` : ''}</span>
    <span class="sub">${p.bookmarks.includes(l.no) ? '★ ' : ''}${done ? '✅ ' : ''}${clock(lecMs(l) / 1000)}</span></button>`;
}
function openLecture(no, sc = 0, li = 0, play = false) {
  halt(); const l = data.lectures.find(x => x.no === no); if (!l) return;
  sc = Math.min(sc, l.scenes.length - 1); li = Math.min(li, l.scenes[sc].lines.length - 1);
  player = { no, scene: sc, line: li, playing: false, picks: player?.no === no ? player.picks : [] }; view = 'lecture'; render(); scrollTo(0, 0);
  if (play) togglePlay(true);
}
function lectureView() {
  const l = lec(), i = data.lectures.indexOf(l), next = data.lectures[i + 1], prev = data.lectures[i - 1], total = lecMs(l); let t = 0;
  const ticks = l.scenes.slice(0, -1).map(s => { t += s.lines.reduce((a, x) => a + lineMs(x), 0); return `<span class="tick" style="left:${t / total * 100}%"></span>`; }).join('');
  return `<div class="class"><div><div class="screen" id="screen">
      <div class="board" id="board"></div>
      <div class="cap ${opt.cap ? '' : 'off'}" id="cap" aria-live="off"></div>
      <div class="seek" id="seek" role="slider" tabindex="0" aria-label="재생 위치" aria-valuemin="0" aria-valuemax="100"><div class="bar"><i></i></div>${ticks}</div>
      <div class="ctl">
        <button data-a="scenePrev" title="이전 단원 (Shift+←)" aria-label="이전 단원">⏮</button>
        <button data-a="linePrev" title="한 문장 뒤로 (←)" aria-label="한 문장 뒤로">↶</button>
        <button class="play" data-a="play" id="play" title="재생/멈춤 (스페이스)"></button>
        <button data-a="lineNext" title="한 문장 앞으로 (→)" aria-label="한 문장 앞으로">↷</button>
        <button data-a="sceneNext" title="다음 단원 (Shift+→)" aria-label="다음 단원">⏭</button>
        <span class="time" id="time"></span><span class="grow hidem"></span>
        <select id="rate" title="배속 (↑ ↓)" aria-label="배속">${[0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.5, 1.7, 2].map(r => `<option value="${r}" ${r === opt.rate ? 'selected' : ''}>${r}배속</option>`).join('')}</select>
        <button data-a="mute" id="muteb" class="${opt.mute ? 'on' : ''}" title="음소거 (M)" aria-label="음소거" aria-pressed="${!!opt.mute}">${opt.mute ? '🔇' : '🔊'}</button>
        <button data-a="cap" id="capb" class="${opt.cap ? 'on' : ''}" title="자막 (C)">자막</button>
        <button data-a="replay" class="hidem" title="지금 문장 다시 듣기 (R)">다시</button>
        <button data-a="fullscreen" title="전체 화면 (F)" aria-label="전체 화면">⛶</button>
      </div></div>
    <div class="under stack"><div class="row"><h1 class="grow">${l.no}. ${esc(l.title)}</h1>
        <button class="starbtn" data-a="mark" title="북마크 (B)" aria-label="북마크">${P().bookmarks.includes(l.no) ? '★' : '☆'}</button></div>
      <div class="row"><button class="btn main" data-a="toQuiz" data-n="${l.no}">✏️ 이 문제 풀기</button>
        <button class="btn" data-a="open" data-n="${prev?.no}" ${prev ? '' : 'disabled'}>이전 강의</button><button class="btn" data-a="open" data-n="${next?.no}" ${next ? '' : 'disabled'}>다음 강의</button>
        <form class="row gono" data-go><label class="sub" for="goNo">번호</label><input class="field" type="number" id="goNo" inputmode="numeric" min="1" placeholder="예: 25"><button class="btn">바로 가기</button></form>
        <label class="row sub"><input type="checkbox" id="autoNext" ${opt.auto ? 'checked' : ''}> 다음 강의 자동 재생</label>
        <button class="btn plain sub" data-a="help">⌨️ 단축키</button></div></div></div>
    <aside class="side"><div class="tabs">${[['toc', '목차'], ['script', '대본'], ['list', '강의 목록'], ['memo', '메모']].map(([k, n]) => `<button data-a="side" data-n="${k}" class="${sideTab === k ? 'on' : ''}">${n}</button>`).join('')}</div><div class="sidebody" id="sidebody"></div></aside></div>`;
}
function drawBoard() {
  const l = lec(), s = l.scenes[player.scene], n = player.line, choose = s.name === '직접 골라 보기';
  const item = (i, k) => {
    const on = i.at <= n, cls = `it ${on ? 'show' : ''} ${i.at === n ? 'new' : ''}`;
    if (i.k === 'en') return `<div class="${cls} en">${md(i.text)}</div>`;
    if (i.k === 'card') return `<div class="${cls} card"><span class="ic">${esc(i.icon)}</span><span>${i.title ? `<span class="t">${md(i.title)}</span>` : ''}${i.title && i.text ? '<br>' : ''}<span class="pre">${md(i.text || '')}</span></span></div>`;
    if (i.k === 'table') return `<div class="${cls} table"><table><tr>${(i.head || []).map(h => `<th>${md(h)}</th>`).join('')}</tr>${i.rows.map((r, j) => `<tr class="${n === i.at + 1 + j ? 'now' : ''}">${r.map(c => `<td>${md(c)}</td>`).join('')}</tr>`).join('')}</table></div>`;
    if (i.k === 'opt') {
      const m = i.mark && n >= i.markAt ? i.mark : '', pick = player.picks.includes(i.id), body = `<b>${esc(i.id)}.</b><span class="grow">${md(i.text)}${i.ko && n > i.at ? `<span class="s">${md(i.ko)}</span>` : ''}${m && i.sub ? `<span class="s">${md(i.sub)}</span>` : ''}${m && pick ? '<span class="s mypick">내가 고른 답</span>' : ''}</span>${m ? `<span class="mk">${m === 'o' ? '○' : '✕'}</span>` : ''}`;
      return choose ? `<button class="${cls} opt ${pick ? 'pick' : ''}" data-a="boardPick" data-n="${esc(i.id)}">${body}</button>` : `<div class="${cls} opt ${m}">${body}</div>`;
    }
    return `<div class="${cls} box ${i.mono ? 'mono' : ''}">${i.mono ? esc(i.text) : md(i.text)}</div>`;
  };
  const b = $('#board'), key = player.no + ':' + player.scene, fresh = b.dataset.key !== key;
  b.dataset.key = key; b.innerHTML = `<h2>${md(s.title)}</h2>${s.items.map(item).join('')}<span class="count" id="count"></span>`;
  if (!fresh) $$('#board .it.show:not(.new)').forEach(e => { e.style.animation = 'none'; });
  if (fresh) { let f = innerWidth < 700 ? 1.12 : 1.32; b.style.setProperty('--fs', f); const min = innerWidth < 700 ? .88 : .7; while (f > min && b.scrollHeight > b.clientHeight + 2) { f -= .04; b.style.setProperty('--fs', f.toFixed(2)); } b.scrollTop = 0; }
  const e = [...b.querySelectorAll('.now,.new,.o,.x')].pop() || [...b.querySelectorAll('.show')].pop();
  if (e && !(choose && n === s.lines.length - 1)) { const r = e.getBoundingClientRect(), v = b.getBoundingClientRect(); if (r.bottom > v.bottom - 10) b.scrollTop += Math.min(r.bottom - v.bottom + 24, r.top - v.top - 10); else if (r.top < v.top) b.scrollTop -= v.top - r.top + 20; }
}
function paint() {
  const l = lec(), s = l.scenes[player.scene], line = s.lines[player.line], total = lecMs(l), t = passed(l, player.scene, player.line);
  drawBoard();
  $('#cap').innerHTML = md(line.t);
  $('#play').textContent = player.playing ? '❚❚' : '▶'; $('#play').setAttribute('aria-label', player.playing ? '멈춤' : '재생');
  $('#seek i').style.width = t / total * 100 + '%'; $('#seek').setAttribute('aria-valuenow', Math.round(t / total * 100));
  $('#time').textContent = `${clock(t / 1000 / opt.rate)} / ${clock(total / 1000 / opt.rate)}`;
  const p = P(); p.pos[l.no] = [player.scene, player.line, t / total * 100]; p.last = { no: l.no, scene: player.scene, line: player.line };
  paintSide();
}
function paintSide(force) {
  const box = $('#sidebody'), l = lec(), key = sideTab + player.no + (sideTab === 'toc' ? '' : '');
  if (force || box.dataset.key !== key) {
    box.dataset.key = key;
    if (sideTab === 'toc') box.innerHTML = l.scenes.map((s, i) => `<button class="toc" data-a="scene" data-n="${i}"><span>${i + 1}</span><span>${esc(s.name)}</span><span class="sub">${clock(passed(l, i, 0) / 1000)}</span></button>`).join('');
    else if (sideTab === 'script') box.innerHTML = l.scenes.map((s, i) => `<p class="sub" style="padding:12px 10px 4px"><b>${esc(s.name)}</b></p>` + s.lines.map((x, j) => `<button class="say ${x.en ? 'eng' : ''}" data-a="jump" data-n="${i},${j}">${md(x.t)}</button>`).join('')).join('');
    else if (sideTab === 'list') { box.innerHTML = data.lectures.map(lecRow).join(''); const c = box.querySelector('.now'); if (c) box.scrollTop = c.offsetTop - box.offsetTop - 120; }
    else box.innerHTML = `<textarea class="memo" id="memo" placeholder="이 강의에서 기억할 것을 적어 두세요. 자동으로 저장돼요." aria-label="강의 메모">${esc(P().memo[l.no] || '')}</textarea>`;
  }
  if (sideTab === 'toc') $$('.toc').forEach((e, i) => e.classList.toggle('now', i === player.scene));
  if (sideTab === 'script') { $$('.say.now').forEach(e => e.classList.remove('now')); const e = box.querySelector(`[data-n="${player.scene},${player.line}"]`); e.classList.add('now'); const y = e.offsetTop - box.offsetTop; if (y < box.scrollTop + 40 || y > box.scrollTop + box.clientHeight - 80) box.scrollTop = y - box.clientHeight / 3; }
}
function step(d) {
  const l = lec(); let { scene, line } = player; line += d;
  if (line >= l.scenes[scene].lines.length) { scene++; line = 0; }
  if (line < 0) { scene--; line = scene >= 0 ? l.scenes[scene].lines.length - 1 : 0; }
  if (scene < 0) return false;
  if (scene >= l.scenes.length) return 'end';
  player.scene = scene; player.line = line; return true;
}
let countT = 0;
function playLine() {
  clearInterval(countT); paint(); saveSoon();
  const line = lec().scenes[player.scene].lines[player.line];
  speak(line.say || line.t, line.en, () => {
    const need = letters(data.quiz.find(q => q.no === player.no)?.ans || 'A').length, w = line.wait >= 5000 && player.picks.length >= need ? 800 : line.wait || 250, end = Date.now() + w;
    if (w >= 5000) { const c = () => { const e = $('#count'); if (e) e.textContent = Math.max(0, Math.ceil((end - Date.now()) / 1000)); }; c(); countT = setInterval(c, 250); }
    timer = setTimeout(advance, w);
  }, opt.rate, opt.mute);
}
function advance() {
  clearInterval(countT); if (!player?.playing) return;
  const r = step(1);
  if (r === true) return playLine();
  const l = lec(), p = P(); if (!p.heard.includes(l.no)) p.heard.push(l.no); delete p.pos[l.no];
  const next = data.lectures[data.lectures.indexOf(l) + 1]; if (next) p.last = { no: next.no, scene: 0, line: 0 }; saveProgress();
  if (next && opt.auto) { toast(`다음 강의: ${next.no}. ${next.title}`); const full = document.fullscreenElement; if (full) { player = { no: next.no, scene: 0, line: 0, playing: true, picks: [] }; playLine(); } else openLecture(next.no, 0, 0, true); }
  else { player.playing = false; $('#play').textContent = '▶'; toast('강의를 다 들었어요. 이제 문제를 풀어 보세요.'); }
}
let soon = 0; const saveSoon = () => { if (!soon) soon = setTimeout(() => { soon = 0; saveProgress(); }, 15000); };
async function togglePlay(on = !player.playing) {
  if (!on) { halt(); clearInterval(countT); paint(); saveProgress(); try { wake?.release(); } catch { /* 없음 */ } wake = null; return; }
  player.playing = true; playLine();
  try { wake ||= await navigator.wakeLock?.request('screen'); } catch { /* 지원 안 함 */ }
}
function goTo(sc, li) { const on = player.playing; clearInterval(countT); halt(); player.scene = sc; player.line = li; if (on) togglePlay(true); else paint(); }
function moveLine(d) { const on = player.playing; clearInterval(countT); halt(); if (step(d) === true && on) togglePlay(true); else paint(); }
function moveScene(d) { const l = lec(), s = d < 0 && player.line > 1 ? player.scene : player.scene + d; if (s >= 0 && s < l.scenes.length) goTo(s, 0); }
function seekTo(r) { const l = lec(), want = lecMs(l) * r; let t = 0; for (let i = 0; i < l.scenes.length; i++) for (let j = 0; j < l.scenes[i].lines.length; j++) { t += lineMs(l.scenes[i].lines[j]); if (t >= want) return goTo(i, j); } }
function setRate(r) { const list = [0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.5, 1.7, 2]; opt.rate = list.includes(r) ? r : 1; saveOpt(); const e = $('#rate'); if (e) e.value = opt.rate; toast(opt.rate + '배속'); if (player?.playing) playLine(); else if (player) paint(); }
const nudgeRate = d => { const L = [0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.5, 1.7, 2]; setRate(L[Math.max(0, Math.min(L.length - 1, L.indexOf(opt.rate) + d))]); };
function boardPick(id) {
  const need = letters(data.quiz.find(q => q.no === player.no)?.ans || 'A').length, a = player.picks, i = a.indexOf(id);
  if (i >= 0) a.splice(i, 1); else { if (need === 1) a.length = 0; else if (a.length >= need) a.shift(); a.push(id); }
  drawBoard();
  if (a.length === need && i < 0) { clearInterval(countT); if (player.playing && player.line === lec().scenes[player.scene].lines.length - 1) { gen++; synth?.cancel(); clearTimeout(timer); timer = setTimeout(advance, 700); } else toast('골랐어요. 이어서 정답 풀이를 들어 보세요.'); }
}
function fullscreen() { document.fullscreenElement ? document.exitFullscreen() : $('#screen').requestFullscreen ? $('#screen').requestFullscreen().catch(() => toast('이 브라우저는 전체 화면을 지원하지 않아요.')) : toast('이 브라우저는 전체 화면을 지원하지 않아요.'); }
document.addEventListener('fullscreenchange', () => { if (player && $('#board')) { $('#board').dataset.key = ''; if (document.fullscreenElement) drawBoard(); else render(); } });

/* ===== ✏️ 문제 ===== */
let run = null, tick = 0, noteTab = '';
const cur = () => data.quiz.find(q => q.no === run.list[run.i]);
const st = () => run.a[run.list[run.i]] ||= { sel: [], done: false };
const wrongList = () => { const p = P(), m = {}; for (const [n, v] of Object.entries(p.quiz)) if (v.wrong) m[n] = v.wrong; for (const r of p.history) if (r.old) for (const n of String(r.wrong).match(/\d+/g) || []) m[n] = (m[n] || 0) + 1; return data.quiz.filter(q => m[q.no]).sort((a, b) => m[b.no] - m[a.no] || a.no - b.no).map(q => q.no); };
const nowWrong = () => data.quiz.filter(q => P().quiz[q.no] && !P().quiz[q.no].ok).map(q => q.no);
function quizHome() {
  const p = P(), w = wrongList(), nw = nowWrong(), m = data.quiz.filter(q => p.bookmarks.includes(q.no)).length, solved = Object.keys(p.quiz).length, d = data.quiz.filter(q => q.doubt?.length).length;
  const from = store.get('from:' + courseId, 1);
  return `<div class="narrow stack"><div class="row"><h1 class="grow">${esc(courseId)} 문제 ${data.quiz.length}개</h1><button class="btn" data-a="nav" data-n="history">📊 학습 기록</button></div>
    ${run && !run.over ? `<div class="panel row"><span class="grow">풀던 문제가 있어요: ${run.i + 1} / ${run.list.length} (NO. ${run.list[run.i]})</span><button class="btn main" data-a="backRun">이어서 풀기</button></div>` : ''}
    <div class="panel stack"><h2>전체 풀기</h2>
      <div class="row"><label for="from">시작 번호</label><input class="field" type="number" id="from" min="1" max="${data.quiz.length}" value="${from}"><span class="sub">번부터</span>
        <label class="row"><input type="checkbox" id="shuffle"> 섞기</label></div>
      <button class="btn main big" data-a="start" data-n="all">문제 풀기</button></div>
    <div class="panel stack"><h2>골라서 풀기</h2><p class="sub">푼 문제 ${solved}개, 지금 틀린 상태인 문제 ${nw.length}개</p>
      <div class="row"><button class="btn wrong" data-a="start" data-n="wrong" ${w.length ? '' : 'disabled'}>🔥 누적 오답 ${w.length}</button>
        <button class="btn wrong" data-a="start" data-n="nowWrong" ${nw.length ? '' : 'disabled'}>아직 못 맞힌 문제 ${nw.length}</button>
        <button class="btn star" data-a="start" data-n="mark" ${m ? '' : 'disabled'}>★ 북마크 ${m}</button>
        <button class="btn" data-a="start" data-n="todo">안 푼 문제 ${data.quiz.length - solved}</button>
        <button class="btn" data-a="start" data-n="doubt" ${d ? '' : 'disabled'}>⚠️ 정답 논란 ${d}</button></div></div>
    <details class="panel"><summary>번호로 고르기</summary><div class="nums">${data.quiz.map(q => { const x = p.quiz[q.no]; return `<button class="${x ? x.ok ? 'o' : 'x' : ''}" data-a="startAt" data-n="${q.no}" title="${esc(q.title)}">${q.no}</button>`; }).join('')}</div></details></div>`;
}
const MODE = { all: '전체 풀기', wrong: '누적 오답', nowWrong: '못 맞힌 문제', mark: '북마크', todo: '안 푼 문제', doubt: '정답 논란', retry: '방금 틀린 문제', one: '한 문제' };
function startQuiz(mode, list, label) {
  const p = P(), from = +($('#from')?.value) || 1, mix = $('#shuffle')?.checked;
  if (mode === 'all' && !list) { store.set('from:' + courseId, from); list = (mix ? data.quiz : data.quiz.filter(q => q.no >= from)).map(q => q.no); }
  list ||= mode === 'wrong' ? wrongList() : mode === 'nowWrong' ? nowWrong() : data.quiz.filter(q => mode === 'mark' ? p.bookmarks.includes(q.no) : mode === 'todo' ? !p.quiz[q.no] : q.doubt?.length).map(q => q.no);
  if (mix) for (let i = list.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[list[i], list[j]] = [list[j], list[i]]; }
  if (!list.length) return toast('풀 문제가 없어요.');
  halt(); run = { list, i: 0, a: {}, mode: label || MODE[mode] + (mode === 'all' ? mix ? ' (섞기)' : ` (${from}번부터)` : ''), sec: 0, pause: false, saved: 0 };
  view = 'quiz'; showQ();
}
function showQ() { quizOpen = true; noteTab = ''; render(); scrollTo(0, 0); clearInterval(tick); tick = setInterval(() => { if (view === 'quiz' && quizOpen && run && !run.pause && !run.over && !document.hidden) { run.sec++; const e = $('#clock'); if (e) e.textContent = clock(run.sec); } }, 1000); if (opt.ttsAuto && !run.over && !st().done) readQ(true); }
let quizOpen = false;
const score = () => { const a = Object.entries(run.a).filter(([, x]) => x.done); return { n: a.length, ok: a.filter(([, x]) => x.ok).length, wrong: a.filter(([, x]) => !x.ok).map(([n]) => +n) }; };
function quizView() {
  if (run.over) return resultView();
  const q = cur(), s = st(), ans = letters(q.ans), sc = score(), mark = P().bookmarks.includes(q.no), hasLec = data.lectures.some(l => l.no === q.no), ko = opt.inline;
  const opts = q.opts.map(o => {
    const c = s.done ? ans.includes(o.id) ? 'o' : s.sel.includes(o.id) ? 'x' : '' : s.sel.includes(o.id) ? 'sel' : '';
    return `<button class="ch ${c} ${ans.length > 1 ? 'multi' : ''}" data-a="pick" data-n="${esc(o.id)}" ${s.done ? 'disabled' : ''} aria-pressed="${s.sel.includes(o.id)}"><span class="k">${esc(o.id)}</span><span class="grow">${md(o.t)}
      <span class="kot" ${ko || s.done ? '' : 'hidden'}>${md(o.ko)}</span>${s.done && o.why ? `<span class="why">${md(o.why)}</span>` : ''}</span></button>`;
  }).join('');
  return `<div class="narrow panel" id="qcard"><div class="qbar"><b>NO. ${q.no}</b><span class="sub">${run.i + 1} / ${run.list.length}, 맞힌 문제 ${sc.ok}/${sc.n}</span>
      <span class="pill" title="학습 시간"><span id="clock">${clock(run.sec)}</span><button data-a="pause" id="pause" title="멈춤/재개 (P)" aria-label="타이머 멈춤 또는 재개">${run.pause ? '▶' : '❚❚'}</button><button data-a="saveTime" title="멈추고 기록하기" aria-label="타이머 멈추고 기록하기">■</button></span>
      <span class="grow"></span><button class="btn" data-a="tools">${opt.tools ? '도구 숨기기' : '도구 펼치기'}</button><button class="btn" data-a="midSave">💾 중간 저장</button><button class="btn" data-a="quizHome">목록</button></div>
    ${opt.tools ? `<div class="tools"><button class="btn" data-a="readEn" title="S">🔊 영문 듣기</button><button class="btn" data-a="readKo" title="K">🇰🇷 번역 듣기</button><button class="btn" data-a="stopRead">정지</button>
      <select class="field" id="qrate" aria-label="낭독 배속">${[0.8, 1, 1.2, 1.5].map(r => `<option value="${r}" ${r === opt.qrate ? 'selected' : ''}>${r}배속</option>`).join('')}</select>
      <label class="row"><input type="checkbox" id="ttsAuto" ${opt.ttsAuto ? 'checked' : ''}> 자동 낭독</label>
      <button class="btn ${opt.inline ? 'on' : ''}" data-a="inline" aria-pressed="${opt.inline}">1:1 번역</button><button class="btn ${opt.full ? 'on' : ''}" data-a="full" aria-pressed="${opt.full}">전체 번역</button><button class="btn ${opt.typing ? 'on' : ''}" data-a="typing" aria-pressed="${opt.typing}">⌨️ 타이핑 연습</button></div>` : ''}
    ${s.done ? `<div class="result ${s.ok ? 'o' : 'x'}">${s.ok ? '정답이에요!' : '틀렸어요.'} 정답은 ${ans.join(', ')}${s.ok ? '' : `, 내가 고른 답은 ${s.sel.join(', ')}`}</div>` : ''}
    <div class="qrow"><div class="q grow">${md(q.q)}</div><button class="starbtn" data-a="mark" title="북마크 (M)" aria-label="북마크">${mark ? '★' : '☆'}</button></div>
    ${ko || s.done ? `<div class="trans">${md(q.ko)}</div>` : ''}${ans.length > 1 && !s.done ? `<p class="sub">정답 ${ans.length}개를 고르세요.</p>` : ''}
    ${opts}
    ${opt.typing ? typingBox() : ''}
    ${opt.full ? `<div class="trans"><b>전체 번역</b>\n${md(q.ko)}\n\n${q.opts.map(o => `<b>${o.id}.</b> ${md(o.ko)}`).join('\n')}</div>` : ''}
    ${s.done ? explain(q) : ''}
    <div class="qfoot"><button class="btn" data-a="prevQ" ${run.i ? '' : 'disabled'}>이전</button>${s.done ? `<button class="btn main" data-a="nextQ">${run.i + 1 < run.list.length ? '다음 문제' : '결과 보기'}</button>` : `<button class="btn main" data-a="submit">정답 제출</button><button class="btn" data-a="nextQ">건너뛰기</button>`}
      <span class="grow"></span>${hasLec ? `<button class="btn" data-a="toLec" data-n="${q.no}">🎧 강의</button>` : ''}</div></div>
    <p class="hint"><kbd>1~5</kbd> <kbd>A~E</kbd> 선택 &nbsp; <kbd>Enter</kbd> 제출/다음 &nbsp; <kbd>T</kbd> 번역 &nbsp; <kbd>M</kbd> 북마크 &nbsp; <kbd>←</kbd> <kbd>→</kbd> 이동 &nbsp; <kbd>?</kbd> 전체 단축키</p>`;
}
function explain(q) {
  const note = notes?.[q.no], skip = /문제$|전체 해석|보기별|시험 포인트/, tabs = note ? note.filter(s => !skip.test(s.h)) : [];
  const vo = data.vocab?.[q.no], words = data.words.filter(w => w.nos.includes(q.no)), pt = (q.point || []).join('\n');
  if (!tabs.some(t => t.h.includes('단어')) && words.length) tabs.push({ h: '🔤 단어', b: '| 단어 | 발음 | 뜻 |\n|---|---|---|\n' + words.map(w => `| ${w.w} | ${w.p} | ${w.m} |`).join('\n') });
  const on = tabs.find(t => t.h === noteTab) || tabs.find(t => t.h.includes('이야기')) || tabs[0];
  return `${q.doubt?.length ? `<div class="warn"><b>⚠️ 정답 확인이 필요한 문제예요</b>\n${q.doubt.map(md).join('\n')}</div>` : ''}
    ${pt ? `<div class="note"><h3>🎯 시험 포인트</h3>${mdBlock(pt)}</div>` : ''}
    ${tabs.length ? `<div class="tabs" style="margin-top:14px">${tabs.map(t => `<button data-a="noteTab" data-n="${esc(t.h)}" class="${t === on ? 'on' : ''}">${esc(t.h.replace(/ \(전체\)|로 보면/g, ''))}</button>`).join('')}</div><div class="note">${vo && on.h.includes('단어') ? vocabTable(vo) : mdBlock(on.b)}</div>` : ''}`;
}
function submit() {
  const q = cur(), s = st(); if (s.done) return; if (!s.sel.length) return toast('정답을 골라 주세요.');
  const ans = letters(q.ans); s.sel.sort(); s.ok = ans.length === s.sel.length && ans.every(a => s.sel.includes(a)); s.done = true;
  const o = P().quiz[q.no] || { wrong: 0 }; P().quiz[q.no] = { ok: s.ok, wrong: (o.wrong || 0) + (s.ok ? 0 : 1), at: Date.now() };
  if (run.mode.startsWith('전체') && !run.mode.includes('섞기')) store.set('from:' + courseId, Math.min(q.no + 1, data.quiz.length));
  stopRead(); saveProgress(); render(); $('.result')?.scrollIntoView({ block: 'nearest' });
}
function moveQ(d) { stopRead(); if (run.i + d < 0) return toast('첫 번째 문제예요.'); run.i += d; if (run.i >= run.list.length) finish(); else showQ(); }
function record(mode) { const s = score(); P().history.push({ date: now(), mode: `${mode}${run.sec ? ' ⏱ ' + korTime(run.sec) : ''}`, score: s.n ? `${s.ok}/${s.n}` : '-', pct: s.n ? Math.round(s.ok / s.n * 100) + '%' : '-', wrong: s.wrong.join(', ') || '없음' }); saveProgress(); return s; }
function finish() { run.over = true; if (score().n) record(run.mode); render(); scrollTo(0, 0); }
function resultView() {
  const s = score(), total = run.list.length;
  return `<div class="narrow panel stack"><h1>다 풀었어요</h1><p class="sub">${esc(courseId)}, ${esc(run.mode)}, ${korTime(run.sec)}</p>
    <div class="row" style="gap:28px"><span class="score">${s.n ? Math.round(s.ok / s.n * 100) : 0}%</span><span>푼 문제 ${s.n} / ${total}<br><b style="color:var(--ok)">정답 ${s.ok}</b>, <b style="color:var(--no)">오답 ${s.wrong.length}</b></span></div>
    <div class="row">${s.wrong.length ? '<button class="btn main" data-a="retry">틀린 문제만 다시 풀기</button>' : ''}<button class="btn" data-a="quizHome">문제 고르기</button><button class="btn" data-a="nav" data-n="history">📊 학습 기록</button></div>
    ${s.wrong.length ? `<h2>틀린 문제</h2>${s.wrong.map(n => { const q = data.quiz.find(x => x.no === n); return `<button class="lec" data-a="startAt" data-n="${n}"><span class="no">${n}</span><span>${esc(q.title || q.q.slice(0, 80))}</span><span class="sub">정답 ${letters(q.ans).join(', ')}</span></button>`; }).join('')}` : ''}</div>`;
}
function readQ(en) { const q = cur(); if (!q) return; halt(); readAll(en ? [{ t: q.q, en: true }, ...q.opts.map(o => ({ t: `Option ${o.id}. ${o.t}`, en: true }))] : [{ t: q.ko }, ...q.opts.map(o => ({ t: `보기 ${o.id}. ${o.ko}` }))]); }
const stopRead = () => { gen++; clearTimeout(timer); synth?.cancel(); };
function pause() { run.pause = !run.pause; $('#pause').textContent = run.pause ? '▶' : '❚❚'; toast(run.pause ? '타이머를 멈췄어요.' : '타이머를 다시 켰어요.'); }

/* 타이핑 연습 */
let typed = { no: 0, text: '', t0: 0, done: false };
const flat = s => plain(s).replace(/\s+/g, ' ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').trim();
function typingTarget() { const q = cur(), a = flat(q.q), b = opt.scope === 'both' ? q.opts.filter(o => letters(q.ans).includes(o.id)).map(o => flat(o.t)).join(' / ') : ''; return b ? a + '\n' + b : a; }
function typingBox() {
  if (typed.no !== run.list[run.i]) typed = { no: run.list[run.i], text: '', t0: 0, done: false };
  return `<div class="type"><div class="row"><b class="grow">⌨️ 영문 타이핑 연습</b><select class="field" id="scope" aria-label="타이핑 범위"><option value="question" ${opt.scope === 'question' ? 'selected' : ''}>지문만</option><option value="both" ${opt.scope === 'both' ? 'selected' : ''}>지문 + 정답 보기</option></select><span class="stat" id="tstat">0타, 100%</span></div>
    <div class="target" id="target" lang="en" translate="no">${typingHtml()}</div><textarea class="field" id="typein" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="위 문장을 그대로 따라 쳐 보세요. 줄바꿈은 Enter나 스페이스 모두 돼요." aria-label="타이핑 입력">${esc(typed.text)}</textarea></div>`;
}
const same = (x, y) => x === y || (y === '\n' && x === ' ');
function typingHtml() { const T = typingTarget(); let h = ''; for (let i = 0; i < T.length; i++) { const c = T[i] === '\n' ? '↵\n' : esc(T[i]); h += i < typed.text.length ? `<span class="${same(typed.text[i], T[i]) ? 'ok' : 'bad'}">${c}</span>` : i === typed.text.length ? `<span class="cur">${c}</span>` : c; } return h; }
function onType(v) {
  typed.text = v.replace(/\r/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"'); if (!typed.t0 && v) typed.t0 = Date.now(); if (!v) typed.t0 = 0;
  const T = typingTarget(); let ok = 0; for (let i = 0; i < Math.min(T.length, typed.text.length); i++) if (same(typed.text[i], T[i])) ok++;
  const min = (Date.now() - typed.t0) / 60000; $('#target').innerHTML = typingHtml();
  $('#tstat').textContent = `${typed.t0 && min > .02 ? Math.round(ok / min) : 0}타, ${typed.text ? Math.round(ok / typed.text.length * 100) : 100}%`;
  if (!typed.done && typed.text.length >= T.length && ok === T.length) { typed.done = true; toast('완벽하게 쳤어요!'); }
}

/* ===== 🔤 단어 ===== */
const KNOWN = 3, newWf = () => ({ from: 1, to: 9999, hide: true, i: 0, open: false, mode: data?.vocab ? opt.wmode || 'no' : 'card', auto: false, find: '', order: null, page: store.get('wpage:' + courseId, 1), sort: 'freq', kind: '' });
let wf = newWf();
const starN = n => n >= 20 ? 3 : n >= 10 ? 2 : n >= 5 ? 1 : 0;
const stars = w => starN(w.n || 0) ? `<span class="freq" title="${w.n}개 문제에 나와요">${'★'.repeat(starN(w.n))}</span>` : '';
const posTag = w => (w.pos ? `<span class="pos p-${{ 동사: 'v', 명사: 'n', 명사구: 'n', 형용사: 'a', 부사: 'd', 숙어: 'i' }[w.pos] || 'e'}">${w.pos}</span>` : '') + (w.sf ? '<span class="pos p-s">Salesforce</span>' : '');
const flatW = x => x.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim(), sameForm = (a, b) => flatW(a) === flatW(b);
const baseOf = w => (w.b || w.w).replace(/\s*\(.*?\)/g, '');
function formRow(w) {
  if (!w.f) return '<span class="sub">해설에 나온 단어</span>';
  return sameForm(w.f, baseOf(w)) ? `<b class="fm">${esc(w.f)}</b> <span class="sub">원형 그대로</span>` : `<b class="fm">${esc(w.f)}</b> <span class="sub">→ 원형</span> <b>${esc(baseOf(w))}</b>`;
}
function vocabTable(list) {
  return `<div class="vt">${list.map(w => `<div class="vr"><button class="vw" data-a="sayWord" data-n="${esc(w.w)}" title="눌러서 듣기"><b>${esc(w.w)}</b> ${stars(w)}<br>${posTag(w)}</button><div>${formRow(w)}</div><div><span class="sub">${md(w.p)}</span><br>${md(w.m)}</div></div>`).join('')}</div>`;
}
function marked(q, list) {
  let t = esc(plain([q.q, ...q.opts.map(o => `${o.id}. ${o.t}`)].join('\n')));
  const f = [...new Set(list.flatMap(w => (w.f || '').split(' … ')).filter(x => x.length > 1))].sort((a, b) => b.length - a.length).map(x => esc(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return f.length ? t.replace(new RegExp(`(?<![\\w&])(${f.join('|')})(?!\\w)`, 'gi'), '<mark>$1</mark>') : t;
}
function wordSet() {
  const p = P(), all = wf.from <= 1 && wf.to >= data.quiz.length, f = wf.find.trim().toLowerCase(), list = wf.mode === 'list';
  let s = data.words.filter(w => (w.nos.length ? w.nos.some(n => n >= wf.from && n <= wf.to) : all) && (!wf.hide || list || (p.words[w.w] || 0) < KNOWN) && (!f || w.w.toLowerCase().includes(f) || w.m.includes(f)) && (!list || !wf.kind || (wf.kind === 'sf' ? w.sf : wf.kind === '명사' ? /^명사/.test(w.pos) : w.pos === wf.kind)));
  if (list) s = s.slice().sort((a, b) => wf.sort === 'abc' ? a.w.localeCompare(b.w) : wf.sort === 'no' ? (a.nos[0] || 999) - (b.nos[0] || 999) : (b.n || 0) - (a.n || 0));
  else if (wf.order) s = s.slice().sort((a, b) => (wf.order[a.w] || 0) - (wf.order[b.w] || 0));
  return s;
}
const PER = 5;
function wordByNo() {
  const nos = data.quiz.map(q => q.no), i = Math.max(0, nos.indexOf(wf.page)), show = nos.slice(i, i + PER); store.set('wpage:' + courseId, nos[i]);
  const mv = `<div class="row"><button class="btn" data-a="wpage" data-n="${nos[Math.max(0, i - PER)]}" ${i ? '' : 'disabled'}>이전 ${PER}문제</button><span class="grow" style="text-align:center"><b>${show[0]}번 ~ ${show[show.length - 1]}번</b></span><button class="btn main" data-a="wpage" data-n="${nos[i + PER]}" ${i + PER < nos.length ? '' : 'disabled'}>다음 ${PER}문제</button></div>`;
  return `<form class="row" data-go><label for="goNo">문제 번호</label><input class="field" type="number" id="goNo" inputmode="numeric" min="1" max="${data.quiz.length}" value="${show[0]}"><button class="btn">바로 가기</button><span class="grow"></span><span class="sub"><span class="freq">★</span> 5문제 <span class="freq">★★</span> 10문제 <span class="freq">★★★</span> 20문제 이상 나온 단어</span></form>${mv}
    ${show.map(n => { const q = data.quiz.find(x => x.no === n), v = data.vocab[n] || []; return `<section class="panel"><div class="row vhead"><h2 class="grow">${n}번. ${esc(q.title)}</h2><button class="btn" data-a="hearNo" data-n="${n}">🔊 이어 듣기</button><button class="btn" data-a="cardNo" data-n="${n}">카드로 외우기</button><button class="btn" data-a="toQuiz" data-n="${n}">✏️ 문제</button></div>
      <details class="ctx"><summary>문제 문장에서 보기</summary><div class="pre">${marked(q, v)}</div></details>${v.length ? vocabTable(v) : '<p class="sub">정리된 단어가 없어요.</p>'}</section>`; }).join('')}${mv}`;
}
function wordView() {
  const p = P(), known = data.words.filter(w => (p.words[w.w] || 0) >= KNOWN).length, m = data.vocab ? [['no', '문제별'], ['card', '카드'], ['list', '전체 목록']] : [['card', '카드'], ['list', '전체 목록']];
  const head = `<div class="row"><h1 class="grow">단어 ${data.words.length}개</h1><span class="sub">외운 단어 ${known}개</span></div><div class="meter"><i style="width:${known / (data.words.length || 1) * 100}%"></i></div>
    <div class="row">${m.map(([k, n]) => `<button class="btn ${wf.mode === k ? 'on' : ''}" data-a="wmode" data-n="${k}">${n}</button>`).join('')}</div>`;
  if (wf.mode === 'no') return `<div class="narrow stack">${head}${wordByNo()}</div>`;
  const range = `<div class="row"><span>문제</span><input type="number" class="field" id="wfrom" value="${wf.from}" min="1" aria-label="시작 번호"><span>~</span><input type="number" class="field" id="wto" value="${Math.min(wf.to, data.quiz.length)}" min="1" aria-label="끝 번호"><span>번</span><span class="grow"></span>`, set = wordSet();
  if (wf.mode === 'list') {
    const kinds = ['', '동사', '명사', '형용사', '부사', '숙어', 'sf'].map(k => `<option value="${k}" ${wf.kind === k ? 'selected' : ''}>${k === '' ? '모든 품사' : k === 'sf' ? 'Salesforce 용어' : k}</option>`).join('');
    return `<div class="narrow stack">${head}${range}<select class="field" id="wkind" aria-label="품사">${kinds}</select><select class="field" id="wsort" aria-label="정렬">${[['freq', '많이 나온 순'], ['no', '문제 번호 순'], ['abc', '알파벳 순']].map(([k, n]) => `<option value="${k}" ${wf.sort === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <input class="field" id="wfind" style="width:100%" placeholder="단어나 뜻으로 찾기" value="${esc(wf.find)}" aria-label="단어 찾기"><p class="sub">${set.length}개</p>
      <div class="panel" style="padding:4px 16px"><div class="vt">${set.map(w => `<div class="vr"><button class="vw" data-a="sayWord" data-n="${esc(w.w)}" title="눌러서 듣기"><b>${esc(w.w)}</b> ${stars(w)}<br>${posTag(w)}</button><div><span class="sub">${md(w.p)}</span><br>${md(w.m)}${w.b ? ` <span class="sub">(원형 ${esc(w.b)})</span>` : ''}</div><div class="sub">${w.n ? `${w.n}개 문제에 나옴` : '해설에 나옴'}<br>정리: ${noLinks(w)}</div></div>`).join('') || '<p style="padding:14px">맞는 단어가 없어요.</p>'}</div></div></div>`;
  }
  const tools = `${range}<button class="btn ${wf.hide ? 'on' : ''}" data-a="whide">외운 단어 숨기기</button><button class="btn ${wf.order ? 'on' : ''}" data-a="wmix">섞기</button></div>`;
  if (!set.length) return `<div class="narrow stack">${head}${tools}<div class="panel">이 범위의 단어를 다 외웠어요. 범위를 바꾸거나 외운 단어를 다시 보이게 해 보세요.</div></div>`;
  wf.i = (wf.i + set.length) % set.length; const w = set[wf.i], no = w.nos.find(n => n >= wf.from && n <= wf.to), v = data.vocab?.[no]?.find(x => x.w === w.w);
  return `<div class="narrow stack">${head}${tools}<button class="flash" data-a="flip"><div class="sub">${wf.i + 1} / ${set.length}${no ? `, ${no}번 문제` : ''}</div><div class="w">${esc(w.w)} ${stars(w)}</div><div>${posTag(w)}</div>${wf.open ? `<div class="p">${md(w.p)}</div><div class="m">${md(w.m)}</div>${v?.f ? `<div style="margin-top:14px">${formRow(v)}</div>` : w.b ? `<div style="margin-top:14px"><span class="sub">원형</span> <b>${esc(w.b)}</b></div>` : ''}` : '<div class="p">눌러서 뜻 보기</div>'}</button>
    ${wf.open && w.nos.length ? `<p style="text-align:center" class="sub">나온 문제: ${noLinks(w)}</p>` : ''}
    <div class="row" style="justify-content:center"><button class="btn" data-a="wprev">이전</button><button class="btn wrong" data-a="dunno">몰라요</button><button class="btn main" data-a="know">알아요 (${p.words[w.w] || 0}/${KNOWN})</button><button class="btn" data-a="wnext">다음</button><button class="btn" data-a="sayWord" data-n="${esc(w.w)}">🔊 듣기</button><button class="btn ${wf.auto ? 'on' : ''}" data-a="wauto">${wf.auto ? '자동 듣기 멈춤' : '자동 듣기'}</button></div>
    <p class="hint"><kbd>스페이스</kbd> 뜻 보기 &nbsp; <kbd>1</kbd> 몰라요 &nbsp; <kbd>2</kbd> 알아요 &nbsp; <kbd>←</kbd> <kbd>→</kbd> 이동 &nbsp; <kbd>S</kbd> 듣기</p></div>`;
}
const noLinks = w => w.nos.slice(0, 12).map(n => `<button class="nolink" data-a="${data.vocab ? 'wnoGo' : 'toQuiz'}" data-n="${n}">${n}번</button>`).join(' ') + (w.nos.length > 12 ? ` 외 ${w.nos.length - 12}개` : '');
const sayable = s => plain(s).replace(/\(.*?\)|[~↔/+=]|[가-힣]+/g, ' ').replace(/\b[AB]\b/g, ' ').replace(/\s+/g, ' ').trim() || plain(s);
function hearNo(n) { const v = data.vocab[n] || []; let i = 0; stopRead(); const go = () => { const w = v[i++]; if (!w || view !== 'word') return; speak(sayable(w.w), true, () => { timer = setTimeout(() => speak(w.m.replace(/\(.*?\)|~/g, ''), false, () => { timer = setTimeout(go, 500); }), 250); }); }; go(); toast(`${n}번 단어 ${v.length}개를 읽을게요.`); }
function grade(ok) { const set = wordSet(), w = set[wf.i]; if (!w) return; const p = P(); p.words[w.w] = ok ? Math.min(KNOWN, (p.words[w.w] || 0) + 1) : 0; if (!(ok && wf.hide && p.words[w.w] >= KNOWN)) wf.i++; wf.open = false; saveProgress(); render(); }
function wmove(d) { wf.i += d; wf.open = false; render(); if (wf.auto) wauto(); }
function wauto() {
  const w = wordSet()[wf.i]; if (!wf.auto || view !== 'word' || wf.mode !== 'card' || !w) { wf.auto = false; return; }
  speak(sayable(w.w), true, () => { timer = setTimeout(() => { wf.open = true; render(); speak(w.m.replace(/\(.*?\)/g, ''), false, () => { timer = setTimeout(() => wmove(1), 1200); }); }, 900); });
}

/* ===== 홈 · 기록 · 설정 ===== */
function homeView() {
  const p = P(), L = data.lectures, last = p.last && L.find(l => l.no === p.last.no), first = L[0], l = last || first, solved = Object.keys(p.quiz).length, okn = Object.values(p.quiz).filter(x => x.ok).length, known = data.words.filter(w => (p.words[w.w] || 0) >= KNOWN).length;
  const bar = (n, t) => `<div class="meter"><i style="width:${t ? n / t * 100 : 0}%"></i></div>`, n = l ? pct(l) : 0, h = p.history.slice(-3).reverse();
  return `<div class="stack">${l ? `<div class="resume"><div class="grow"><p>${last ? '이어서 들을 강의' : '첫 강의부터 시작해 보세요'}</p><h1>${l.no}. ${esc(l.title)}</h1>${n && n < 100 ? `<div class="meter"><i style="width:${n}%"></i></div>` : ''}</div><button class="btn main big" data-a="resume" data-n="${l.no}">▶ ${last ? '이어 듣기' : '듣기'}</button></div>` : ''}
    <div class="three"><div class="panel part"><h2>🎧 강의</h2>${bar(p.heard.length, L.length)}<p class="sub grow">${L.length ? `${L.length}개 중 ${p.heard.length}개 들음` : '강의가 없는 과목이에요'}</p><button class="btn" data-a="lecList" ${L.length ? '' : 'disabled'}>강의 목록</button></div>
      <div class="panel part"><h2>✏️ 문제</h2>${bar(solved, data.quiz.length)}<p class="sub grow">${data.quiz.length}개 중 ${solved}개 풀고 ${okn}개 맞힘</p><div class="row"><button class="btn main" data-a="nav" data-n="quiz">문제 풀기</button><button class="btn wrong" data-a="start" data-n="wrong" ${wrongList().length ? '' : 'disabled'}>오답 ${wrongList().length}</button><button class="btn star" data-a="start" data-n="mark" ${p.bookmarks.length ? '' : 'disabled'}>★ ${p.bookmarks.length}</button></div></div>
      <div class="panel part"><h2>🔤 단어</h2>${bar(known, data.words.length)}<p class="sub grow">${data.words.length}개 중 ${known}개 외움</p><button class="btn" data-a="nav" data-n="word">단어 외우기</button></div></div>
    ${h.length ? `<div class="panel"><div class="row"><h2 class="grow">최근 기록</h2><button class="btn plain" data-a="nav" data-n="history">전체 보기</button></div>${histTable(h)}</div>` : ''}</div>`;
}
const histTable = r => `<div style="overflow-x:auto"><table class="hist"><tr><th>일시</th><th>방식</th><th>점수</th><th>정답률</th><th>틀린 번호</th></tr>${r.map(x => `<tr><td>${esc(x.date)}</td><td>${esc(x.mode)}</td><td>${esc(x.score)}</td><td><b>${esc(x.pct)}</b></td><td>${esc(x.wrong)}</td></tr>`).join('')}</table></div>`;
function historyView() { const h = P().history; return `<div class="narrow stack"><div class="row"><h1 class="grow">${esc(courseId)} 학습 기록</h1><button class="btn" data-a="exportHist" ${h.length ? '' : 'disabled'}>history.md로 내려받기</button></div><p class="sub">예전 Quiz-note의 history.md와 bookmarks.json은 설정에서 파일로 가져올 수 있어요.</p><div class="panel">${h.length ? histTable(h.slice().reverse()) : '아직 기록이 없어요. 문제를 풀면 여기에 쌓여요.'}</div></div>`; }
function setupView() {
  const vs = (l, k) => { const v = voices(l); return `<select class="field" id="${k}"><option value="">자동 선택</option>${v.map(x => `<option ${opt[k] === x.name ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`; };
  return `<div class="narrow stack"><h1>설정</h1><div id="msg" class="err" hidden></div>
    <div class="panel stack"><h2>GitHub에서 불러오기</h2>${VAULT ? `<p>이 기기는 비밀번호 4자리로 연결돼 있어요. 진도는 자동으로 저장돼요.</p><p class="sub">${esc(syncMsg)}</p><div class="row"><button class="btn main" data-a="syncNow">지금 동기화</button><button class="btn" data-a="lock">🔒 잠그기</button><button class="btn" data-a="forget">연결 지우기</button></div>` : `<p class="sub">이 기기에서 처음 한 번만 ${OWNER}/${REPO} 토큰과 사용할 숫자 4자리를 넣으세요. 다음부터는 4자리만 넣으면 돼요.</p>
      <div class="row"><input type="password" class="field grow" id="token" placeholder="github_pat_..." autocomplete="off" aria-label="GitHub 토큰"></div><div class="row"><input type="password" class="field grow" id="newpin" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="비밀번호 숫자 4자리" aria-label="비밀번호 숫자 4자리"><button class="btn main" data-a="connect">연결</button></div>`}</div>
    <div class="panel stack"><h2>파일로 열기</h2><p class="sub">lecture-data 폴더의 courses/*.json(과목)과 notes/*.md(노트)를 한꺼번에 고를 수 있어요. 새 과목은 아래 프롬프트로 만든 문제집, 노트, 단어장, 강의 대본을 고르세요. 예전 history.md, bookmarks.json도 돼요.</p><input type="file" id="files" accept=".json,.md,.txt" multiple aria-label="파일 열기"></div>
    <div class="panel stack"><h2>목소리</h2><div class="row"><span style="width:60px">한국어</span>${vs('ko', 'voKo')}<button class="btn" data-a="tryKo">들어 보기</button></div><div class="row"><span style="width:60px">영어</span>${vs('en', 'voEn')}<button class="btn" data-a="tryEn">들어 보기</button></div><p class="sub">PC에서는 Edge의 "Natural" 목소리가 가장 자연스러워요.</p></div>
    <div class="panel stack"><h2>새 덤프로 과목 만들기</h2><p class="sub">아래 순서대로 프롬프트를 복사해 Claude에 붙여 넣으세요. 결과를 <b>과목이름_종류</b>로 저장해 위의 "파일로 열기"에서 고르면 한 과목으로 합쳐져요. 10문제씩 나눠 만들어도 돼요.</p>
      ${PROMPTS.map((x, i) => `<details class="pr"><summary><b>${i + 1}. ${x.name}</b> <span class="sub">${x.file}</span></summary><p class="sub" style="margin:8px 0">${x.need}</p><button class="btn main" data-a="copyPrompt" data-n="${i}">프롬프트 복사</button><div class="note"><pre>${esc(x.text)}</pre></div></details>`).join('')}
      <div class="row"><span class="grow sub">다 만든 과목은 두 파일로 내려받아 .json은 lecture-data/courses, .md는 lecture-data/notes 폴더에 넣고 upload.bat을 실행하세요. 다른 기기에서도 보여요.</span><button class="btn" data-a="exportCourse" ${data ? '' : 'disabled'}>${esc(courseId || '과목')}.json 내려받기</button><button class="btn" data-a="exportNotes" ${data ? '' : 'disabled'}>${esc(courseId || '과목')}.md 내려받기</button></div></div></div>`;
}
function lockView() { return `<form class="panel stack" id="lockForm" style="max-width:380px;margin:8vh auto 0"><h1>비밀번호 4자리</h1><input type="password" id="pw" class="field" style="width:100%;font-size:1.6rem;text-align:center;letter-spacing:.4em" inputmode="numeric" maxlength="4" autocomplete="off" required aria-label="비밀번호 4자리"><label class="row"><input type="checkbox" id="keep"> 이 탭을 닫을 때까지 열어두기</label><button class="btn main big" id="go" style="width:100%">열기</button><div id="msg" class="err" hidden></div><button type="button" class="btn plain sub" data-a="forget">비밀번호를 잊었어요</button></form>`; }

/* ===== 화면 ===== */
function nav() {
  const m = [['home', '홈'], ['lecture', '강의'], ['quiz', '문제'], ['word', '단어'], ['history', '기록']];
  $('#top').innerHTML = `<div class="nav"><span class="brand">📚 공부방</span>${data && !locked ? `<select id="course" aria-label="과목">${courses.map(c => `<option ${c === courseId ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><nav class="menu">${m.map(([k, n]) => `<button data-a="nav" data-n="${k}" class="${view === k ? 'on' : ''}">${n}</button>`).join('')}</nav>` : ''}<span class="grow"></span><span id="sync">${esc(syncMsg)}</span>
    <button class="icon" data-a="theme" title="밝게/어둡게" aria-label="밝게 또는 어둡게">${opt.theme === 'dark' ? '☀️' : '🌙'}</button>${locked ? '' : '<button class="icon" data-a="help" title="단축키 (?)" aria-label="단축키">⌨️</button><button class="icon" data-a="nav" data-n="setup" title="설정" aria-label="설정">⚙️</button>'}</div>`;
}
function render() {
  nav(); const a = $('#app');
  if (locked) { a.innerHTML = lockView(); $('#pw').focus(); return; }
  if (!data) view = 'setup';
  if (view === 'lecture' && player) { a.innerHTML = lectureView(); paint(); return; }
  a.innerHTML = view === 'home' ? homeView() : view === 'lecture' ? lectureList() : view === 'quiz' ? (run && quizOpen ? quizView() : quizHome()) : view === 'word' ? wordView() : view === 'history' ? historyView() : setupView();
}
function fail(t) { const m = $('#msg'); if (m) { m.hidden = false; m.textContent = t; m.scrollIntoView({ block: 'nearest' }); } else toast(t); }
function help() {
  const T = (t, r) => `<h3 style="margin-top:14px">${t}</h3><table>${r.map(([k, d]) => `<tr><td>${k.split(' ').map(x => `<kbd>${esc(x)}</kbd>`).join(' ')}</td><td>${d}</td></tr>`).join('')}</table>`;
  $('#help').innerHTML = `<div class="row"><h2 class="grow">단축키</h2><button class="btn" data-a="closeHelp">닫기</button></div>
    ${T('강의', [['스페이스', '재생 / 멈춤'], ['← →', '한 문장 뒤로 / 앞으로'], ['Shift+← Shift+→', '이전 / 다음 단원'], ['↑ ↓', '배속 올리기 / 내리기'], ['N P', '다음 / 이전 강의'], ['R', '지금 문장 다시 듣기'], ['M', '음소거 (소리만 끄기)'], ['C', '자막 켜고 끄기'], ['F', '전체 화면'], ['G', '번호 넣어서 강의 바로 가기'], ['B', '북마크'], ['Q', '이 강의의 문제 풀기'], ['1~5 A~E', '"직접 골라 보기"에서 보기 고르기']])}
    ${T('문제', [['1~5 A~E', '보기 고르기'], ['Enter', '정답 제출 / 다음 문제'], ['← →', '이전 / 다음 문제'], ['T', '1:1 번역'], ['G', '전체 번역'], ['Y', '타이핑 연습'], ['S K', '영문 / 번역 듣기'], ['X', '소리 정지'], ['P', '타이머 멈춤 / 재개'], ['M', '북마크 (채점 뒤에는 B도 돼요)'], ['L', '이 문제의 강의 듣기']])}
    ${T('단어', [['스페이스', '뜻 보기'], ['1 2', '몰라요 / 알아요'], ['← →', '이전 / 다음'], ['S', '듣기']])}<p class="sub" style="margin-top:12px">휴대폰에서는 문제 화면을 옆으로 밀면 이전·다음 문제로 넘어가요.</p>`;
  $('#help').showModal();
}
function toggleMark(no) { const m = P().bookmarks, i = m.indexOf(no); i < 0 ? m.push(no) : m.splice(i, 1); saveProgress(); const on = i < 0; $$('.starbtn').forEach(e => { e.textContent = on ? '★' : '☆'; }); toast(on ? `${no}번을 북마크했어요.` : `${no}번 북마크를 뺐어요.`); }
function go(v) { halt(); clearInterval(countT); if (wf.auto) wf.auto = false; if (v === 'lecture' && view === 'lecture') player = null; if (v === 'quiz' && view === 'quiz') quizOpen = false; view = v; render(); scrollTo(0, 0); }
function goNumber(no) {
  if (view === 'word') { if (!data.vocab?.[no]) return toast(`${no || ''}번 단어가 없어요.`); wf.page = no; return render(), scrollTo(0, 0); }
  if (!data.lectures.some(l => l.no === no)) return toast(`1번부터 ${data.lectures.length}번까지 넣을 수 있어요.`); acts.open(no);
}
function solveOne(no) { halt(); startQuiz('one', [no]); }
function setOpt(k, v = !opt[k]) { opt[k] = v; saveOpt(); render(); }

/* ===== 누르기 ===== */
const acts = {
  nav: n => go(n), theme() { opt.theme = opt.theme === 'dark' ? 'light' : 'dark'; saveOpt(); document.documentElement.dataset.theme = opt.theme; nav(); }, help, closeHelp: () => $('#help').close(),
  lecFilter(n) { lecFilter = n; render(); }, open: n => openLecture(+n, ...(P().pos[n] || [0, 0]).slice(0, 2), true), resume: n => { const l = P().last; openLecture(+n, l?.scene || 0, l?.line || 0, true); },
  play: () => togglePlay(), linePrev: () => moveLine(-1), lineNext: () => moveLine(1), scenePrev: () => moveScene(-1), sceneNext: () => moveScene(1), replay: () => goTo(player.scene, player.line),
  scene: n => goTo(+n, 0), jump: n => goTo(...n.split(',').map(Number)), cap() { opt.cap = !opt.cap; saveOpt(); $('#cap').classList.toggle('off', !opt.cap); $('#capb').classList.toggle('on', opt.cap); }, fullscreen, boardPick,
  mute() {
    opt.mute = !opt.mute; if (opt.mute && !opt.cap) acts.cap(); saveOpt();
    const b = $('#muteb'); b.textContent = opt.mute ? '🔇' : '🔊'; b.classList.toggle('on', opt.mute); b.setAttribute('aria-pressed', opt.mute);
    toast(opt.mute ? '소리를 껐어요. 화면과 자막은 계속 넘어가요.' : '소리를 켰어요.'); if (player.playing && !$('#count')?.textContent) playLine();
  },
  side(n) { sideTab = n; $$('.side .tabs button').forEach(e => e.classList.toggle('on', e.dataset.n === n)); paintSide(true); }, mark: () => toggleMark(view === 'lecture' ? player.no : run.list[run.i]), toQuiz: n => solveOne(+n),
  start: n => startQuiz(n), startAt: n => { const m = $('#shuffle'); if (m) m.checked = false; run?.over && quizOpen ? solveOne(+n) : startQuiz('all', data.quiz.filter(q => q.no >= +n).map(q => q.no), `전체 풀기 (${n}번부터)`); }, lecList() { player = null; view = 'lecture'; render(); scrollTo(0, 0); }, backRun: () => showQ(), quizHome() { stopRead(); quizOpen = false; view = 'quiz'; render(); scrollTo(0, 0); },
  pick(n) { const s = st(); if (s.done) return; const need = letters(cur().ans).length, i = s.sel.indexOf(n); if (i >= 0) s.sel.splice(i, 1); else { if (need === 1) s.sel = []; s.sel.push(n); } $$('.ch').forEach(e => { const on = s.sel.includes(e.dataset.n); e.classList.toggle('sel', on); e.setAttribute('aria-pressed', on); }); },
  submit, nextQ: () => moveQ(1), prevQ: () => moveQ(-1), readEn: () => readQ(true), readKo: () => readQ(false), stopRead, inline: () => setOpt('inline'), full: () => setOpt('full'), typing() { setOpt('typing'); if (opt.typing) $('#typein')?.focus(); }, tools: () => setOpt('tools'), noteTab(n) { noteTab = n; const y = scrollY; render(); scrollTo(0, y); },
  toLec: n => { const p = P().pos[n] || [0, 0]; openLecture(+n, p[0], p[1], true); }, pause,
  saveTime() { if (run.sec < 5) return toast('5초 이상 공부한 뒤에 기록할 수 있어요.'); run.pause = true; $('#pause').textContent = '▶'; if (!confirm(`학습 시간 ${korTime(run.sec)}을 기록할까요?`)) return; record('학습 시간'); run.sec = 0; $('#clock').textContent = clock(0); toast('학습 시간을 기록했어요.'); },
  midSave() { if (!score().n) return toast('한 문제 이상 푼 뒤에 저장할 수 있어요.'); const s = record('중간 저장: ' + run.mode); toast(`${s.n}문제 기록을 저장했어요.`); if (token) pushProgress(); }, retry() { startQuiz('retry', score().wrong); },
  whide() { wf.hide = !wf.hide; wf.i = 0; wf.open = false; render(); }, wmix() { wf.order = wf.order ? null : Object.fromEntries(data.words.map(w => [w.w, Math.random()])); wf.i = 0; wf.open = false; render(); }, wmode(n) { halt(); wf.auto = false; wf.mode = opt.wmode = n; saveOpt(); if (wf.from === wf.to) { wf.from = 1; wf.to = 9999; wf.hide = true; } wf.find = ''; wf.i = 0; wf.open = false; render(); }, wpage(n) { halt(); wf.page = +n; render(); scrollTo(0, 0); }, hearNo, cardNo(n) { halt(); wf.mode = 'card'; wf.from = wf.to = +n; wf.hide = false; wf.i = 0; wf.open = false; render(); scrollTo(0, 0); }, wnoGo(n) { halt(); wf.mode = 'no'; wf.page = +n; render(); scrollTo(0, 0); },
  flip() { wf.open = !wf.open; render(); }, wprev: () => wmove(-1), wnext: () => wmove(1), know: () => grade(true), dunno: () => grade(false), sayWord: n => speak(sayable(n), true), wauto() { wf.auto = !wf.auto; if (!wf.auto) stopRead(); render(); wauto(); },
  exportHist() { const t = ['# 📊 학습 기록 (Study History)', '', '| 풀이 일시 | 과목명 | 풀이 모드 | 맞춘 개수/전체 | 정답률 | 틀린 문제 번호 |', '|:---:|:---|:---|:---:|:---:|:---|', ...P().history.map(r => `| ${r.date} | ${courseId}.md | ${r.mode} | ${r.score} | ${r.pct} | ${r.wrong} |`), ''].join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/markdown' })); a.download = 'history.md'; a.click(); },
  async connect(_, b) {
    const t = $('#token').value.trim(), pin = $('#newpin').value; if (!t || !/^\d{4}$/.test(pin)) return fail('토큰과 숫자 4자리를 모두 넣어 주세요.');
    token = t; b.disabled = true; b.textContent = '연결 중';
    try { await pullGitHub(); await lockToken(t, pin); view = 'home'; await openCourse(courses.includes(courseId) ? courseId : courses[0]); } catch (e) { token = ''; b.disabled = false; b.textContent = '연결'; setSync(''); fail(`연결하지 못했어요: ${e.message}. 토큰이 ${REPO}를 열 수 있는지 확인하세요.`); }
  },
  async syncNow() { try { await pullGitHub(); await pushProgress(); await openCourse(courseId); toast('동기화했어요.'); } catch (e) { fail('동기화하지 못했어요: ' + e.message); } }, lock() { session.set(''); location.reload(); }, forget() { if (confirm('이 기기에 저장한 연결을 지울까요? 다시 쓰려면 토큰을 넣어야 해요.')) forget(); },
  tryKo: () => speak('안녕하세요! 이번 강의를 시작할게요.', false), tryEn: () => speak('Which three features should be part of the solution design?', true), async copyPrompt(n) { try { await navigator.clipboard.writeText(PROMPTS[n].text); toast(PROMPTS[n].name + ' 프롬프트를 복사했어요.'); } catch { toast('복사하지 못했어요. 글을 직접 골라 복사해 주세요.'); } },
  async exportNotes() { const n = await take('note:' + courseId); if (!n) return toast('이 과목에는 노트가 없어요.'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([n], { type: 'text/markdown' })); a.download = courseId + '.md'; a.click(); },
  exportCourse() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...data, lectures: data.lectures.map(({ _ms, ...l }) => l) })], { type: 'application/json' })); a.download = courseId + '.json'; a.click(); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; if (e.detail && b.blur && !b.closest('dialog')) b.blur(); acts[b.dataset.a]?.(b.dataset.n, b); });
document.addEventListener('submit', async e => {
  if (e.target.matches('[data-go]')) { e.preventDefault(); return goNumber(+e.target.querySelector('input').value); }
  if (e.target.id !== 'lockForm') return; e.preventDefault();
  const b = $('#go'), keep = $('#keep').checked; b.disabled = true; b.textContent = '여는 중'; let t;
  try { t = await unlock($('#pw').value); } catch { const n = store.get('fails', 0) + 1; store.set('fails', n); if (n >= 5) return forget(); b.disabled = false; b.textContent = '열기'; $('#pw').value = ''; $('#pw').focus(); return fail(`비밀번호가 맞지 않아요. ${5 - n}번 더 틀리면 이 기기의 연결이 지워져요.`); }
  store.set('fails', 0); if (keep) session.set(t); view = 'home'; await enter(t);
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'typein') onType(t.value);
  else if (t.id === 'memo') { P().memo[player.no] = t.value; saveSoon(); store.set('progress', progress); }
  else if (t.id === 'lecFind') { lecFind = t.value; render(); const x = $('#lecFind'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }
  else if (t.id === 'wfind') { wf.find = t.value; render(); const x = $('#wfind'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'course') { if (view === 'setup') view = 'home'; await openCourse(t.value); }
  else if (t.id === 'rate') setRate(+t.value); else if (t.id === 'qrate') { opt.qrate = +t.value; saveOpt(); } else if (t.id === 'autoNext') { opt.auto = t.checked; saveOpt(); }
  else if (t.id === 'ttsAuto') { opt.ttsAuto = t.checked; saveOpt(); if (t.checked && !st().done) readQ(true); } else if (t.id === 'scope') { opt.scope = t.value; typed.no = 0; setOpt('scope', t.value); }
  else if (t.id === 'shuffle') $('#from').disabled = t.checked; else if (t.id === 'voKo' || t.id === 'voEn') { opt[t.id] = t.value; saveOpt(); }
  else if (t.id === 'wfrom' || t.id === 'wto') { wf[t.id === 'wfrom' ? 'from' : 'to'] = +t.value || 1; wf.i = 0; wf.open = false; render(); }
  else if (t.id === 'wkind' || t.id === 'wsort') { wf[t.id.slice(1)] = t.value; render(); }
  else if (t.id === 'files') openFiles([...t.files]);
});
async function need(id, f) { const c = await take(id); if (!c) throw new Error(`${f}: "${id}" 문제집이 없어요. 문제집을 먼저 열거나 파일 이름을 과목이름_종류로 바꿔 주세요.`); return c; }
const splitRaw = t => Object.fromEntries(t.replace(/\r\n/g, '\n').split(/^(?=## 📝 NO\. \d+)/m).filter(x => /^## 📝 NO/.test(x)).map(x => [+x.match(/NO\. (\d+)/)[1], x.endsWith('\n') ? x : x + '\n']));
let sayBase = null;
async function sayDict(c) {
  if (!sayBase) { sayBase = {}; try { for (const l of (await (await fetch('tools/say_dict.txt')).text()).split(/\r?\n/)) { const [a, b] = l.split('\t'); if (b) sayBase[a] = b; } } catch { /* 파일로 열면 못 읽음 */ } }
  const d = { ...sayBase }; for (const w of c.words) { const p = plain(w.p || ''); if (/^[가-힣 ]+$/.test(p) && /^[A-Za-z][A-Za-z .'&/-]*$/.test(w.w)) d[w.w.toLowerCase()] ||= p; } return d;
}
/* 노트의 보기 설명, 시험 포인트, 제목을 문제에 채운다 */
function fromNotes(c, n) {
  for (const q of c.quiz) {
    const s = n[q.no]; if (!s) continue; const g = k => s.find(x => x.h.includes(k))?.b || '';
    if (!q.title && s.title) q.title = s.title;
    for (const l of g('보기별').split('\n')) { const x = l.split('|').map(y => y.trim()), o = q.opts.find(y => x[1] && y.id === x[1].replace(/\W/g, '')); if (o && x.length > 4) o.why = x[x.length - 2]; }
    const p = g('시험 포인트').split('\n').filter(x => x.trim()); if (p.length) q.point = p;
    const w = g('확인 필요'); if (w) q.doubt = w.split('\n').filter(x => x.trim());
  }
}
function addVocab(c, t) {
  c.vocab ||= {}; const text = {}; for (const q of c.quiz) text[q.no] = plain([q.q, ...q.opts.map(o => o.t)].join(' ')).toLowerCase(); let n = 0;
  for (const x of t.replace(/\r/g, '').split(/^(?=## +NO)/m).filter(x => /^## +NO/.test(x))) {
    const no = +x.match(/\d+/)[0], rows = x.split('\n').filter(l => l.startsWith('|')).map(l => l.replace(/^\||\|\s*$/g, '').split('|').map(y => y.trim())), H = rows[0] || [], ix = k => H.findIndex(h => h.includes(k)), list = [];
    for (const r of rows.slice(2)) { const get = k => ix(k) < 0 ? '' : (r[ix(k)] || ''), w = plain(get('단어')); if (!w) continue; const o = { w, p: get('발음'), m: get('뜻'), pos: plain(get('품사')) || '' }; if (get('형태')) o.f = plain(get('형태')); if (get('원형') && plain(get('원형')) !== w) o.b = plain(get('원형')); if (/☁|salesforce/i.test(get('구분'))) o.sf = 1; list.push(o); n++; }
    c.vocab[no] = list;
  }
  const all = new Map(); for (const [no, l] of Object.entries(c.vocab)) for (const w of l) { const a = all.get(w.w) || { ...w, nos: [] }; delete a.f; a.nos.push(+no); all.set(w.w, a); a.fs = [...(a.fs || []), w.f, w.w, w.b].filter(Boolean).map(y => y.toLowerCase()); }
  for (const a of all.values()) { const f = [...new Set(a.fs)].map(y => new RegExp('(?<![a-z])' + y.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z])')); a.n = Object.values(text).filter(y => f.some(r => r.test(y))).length; delete a.fs; for (const no of a.nos) for (const w of c.vocab[no]) if (w.w === a.w) w.n = a.n; }
  c.words = [...all.values()]; return n;
}
async function openFiles(files) {
  const got = []; let last = '';
  try {
    const rank = f => /\.json$/i.test(f.name) ? 0 : /문제/.test(f.name) ? 1 : /노트|note/i.test(f.name) ? 3 : /단어|vocab/i.test(f.name) ? 4 : /강의|대본/.test(f.name) ? 5 : 2;
    files.sort((a, b) => rank(a) - rank(b));
    for (const f of files) {
      const id = f.name.replace(/\.(json|md|txt)$/i, ''), s = (await f.text()).replace(/^\uFEFF/, '');
      if (/\.json$/i.test(f.name)) {
        const j = JSON.parse(s);
        if (j.bookmarks) { for (const [k, v] of Object.entries(j.bookmarks)) { const p = P(k.replace(/\.md$/, '')); p.bookmarks = [...new Set([...p.bookmarks, ...v])].sort((a, b) => a - b); } got.push('북마크'); }
        else if (j.courses && !j.quiz) { progress = merge(j, progress); got.push('진도'); }
        else { await saveCourse(id, j); last = id; got.push(id); }
      } else if (/\| *풀이 일시 *\|/.test(s)) {
        for (const l of s.split('\n')) { const c = l.trim().split('|').slice(1, -1).map(x => x.trim()); if (c.length < 6 || !/^\d{4}-/.test(c[0])) continue; const h = P(c[1].replace(/\.md$/, '')).history; if (!h.some(r => r.date === c[0] && r.score === c[3] && r.mode === c[2])) h.push({ date: c[0], mode: c[2], score: c[3], pct: c[4], wrong: c[5], old: true }); }
        got.push('학습 기록');
      } else {
        const cid = id.replace(/[_ -]*(study-?notes?|문제집?|노트|단어장?|vocab|강의|대본).*$/i, '') || courseId || id;
        if (/^# NO\. \d+ *\|/m.test(s) && /^== /m.test(s)) {
          const c = await need(cid, f.name), r = LectureScript.parse(s, c.quiz, await sayDict(c)); if (r.bad.length) throw new Error(`${f.name} 대본을 고쳐 주세요. ${r.bad.slice(0, 5).join(' / ')}`);
          const m = new Map(c.lectures.map(l => [l.no, l])); r.lectures.forEach(l => m.set(l.no, l)); c.lectures = [...m.values()].sort((a, b) => a.no - b.no); await saveCourse(cid, c); last = cid; got.push(`${cid} 강의 ${r.lectures.length}개`);
        } else if (/^### 🇬🇧 문제/m.test(s)) {
          const k = 'note:' + cid, old = splitRaw(await take(k) || ''), add = splitRaw(s); await put(k, Object.values({ ...old, ...add }).join('')); if (await take(cid)) { const c = await take(cid); fromNotes(c, splitNotes(s)); await saveCourse(cid, c); } last ||= cid; got.push(`${cid} 노트 ${Object.keys(add).length}개`);
        } else if (/^\|[^\n]*단어[^\n]*\| *(품사|발음)/m.test(s) && /^## +NO\.? *\d+/m.test(s)) {
          const c = await need(cid, f.name), n = addVocab(c, s); await saveCourse(cid, c); last = cid; got.push(`${cid} 단어 ${n}개`);
        } else {
          const quiz = parseQuizMd(s); if (!quiz.length) throw new Error(f.name + '에서 문제를 찾지 못했어요.');
          const old = await take(cid); if (old && !old.local) throw new Error(`${cid} 과목이 이미 있어서 덮어쓰지 않았어요. 파일 이름을 바꿔 주세요.`);
          const m = new Map((old?.quiz || []).map(q => [q.no, q])); quiz.forEach(q => m.set(q.no, q));
          const c = { title: cid, lectures: [], words: [], ...old, local: true, quiz: [...m.values()].sort((a, b) => a.no - b.no) }; const n = await take('note:' + cid); if (n) fromNotes(c, splitNotes(n)); await saveCourse(cid, c); last = cid; got.push(`${cid} (${quiz.length}문제)`);
        }
      }
    }
    saveProgress(); view = 'home'; await openCourse(last && !['FSC', 'ADM'].includes(last) ? last : courses.includes(courseId) ? courseId : courses.includes('FSC') ? 'FSC' : last || courses[0] || ''); toast('열었어요: ' + got.join(', '));
  } catch (e) { fail('파일을 열지 못했어요. ' + e.message); }
}

/* ===== 재생바 끌기 · 스와이프 ===== */
document.addEventListener('pointerdown', e => { const s = e.target.closest('#seek'); if (!s) return; const f = v => { const r = s.getBoundingClientRect(); return Math.max(0, Math.min(1, (v.clientX - r.left) / r.width)); }, mv = v => { $('#seek i').style.width = f(v) * 100 + '%'; }, up = v => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); seekTo(f(v)); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); });
let sw = null;
document.addEventListener('touchstart', e => { sw = e.touches.length === 1 && e.target.closest('#qcard') && !e.target.closest('textarea,.tw,pre,.tabs,select') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
document.addEventListener('touchend', e => { if (!sw || !run) return; const x = e.changedTouches[0].clientX - sw[0], y = e.changedTouches[0].clientY - sw[1]; sw = null; if (Math.abs(x) > 80 && Math.abs(x) > Math.abs(y) * 1.8) moveQ(x < 0 ? 1 : -1); }, { passive: true });

/* ===== 단축키 ===== */
document.addEventListener('keydown', e => {
  if (locked || !data || e.ctrlKey || e.altKey || e.metaKey || e.isComposing || $('#help').open) return;
  const t = e.target, tag = t.tagName; if (tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && t.type !== 'checkbox')) { if (e.key === 'Escape') t.blur(); return; }
  if (e.key === '?') { e.preventDefault(); return help(); }
  if (tag === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;
  const code = e.code, L = code.startsWith('Key') ? code[3] : '', num = +(code.match(/^(?:Digit|Numpad)([1-8])$/) || [])[1] || 0, use = f => { e.preventDefault(); f(); };
  if (view === 'lecture' && player) {
    const choosing = lec().scenes[player.scene].name === '직접 골라 보기', ids = choosing ? lec().scenes[player.scene].items.filter(i => i.k === 'opt').map(i => i.id) : [], id = num ? ids[num - 1] : ids.includes(L) ? L : '';
    if (id) return use(() => boardPick(id));
    const list = data.lectures, i = list.indexOf(lec());
    if (code === 'Space') use(() => togglePlay()); else if (code === 'ArrowLeft') use(() => e.shiftKey ? moveScene(-1) : moveLine(-1)); else if (code === 'ArrowRight') use(() => e.shiftKey ? moveScene(1) : moveLine(1));
    else if (code === 'ArrowUp') use(() => nudgeRate(1)); else if (code === 'ArrowDown') use(() => nudgeRate(-1));
    else if (L === 'N' && list[i + 1]) acts.open(list[i + 1].no); else if (L === 'P' && list[i - 1]) acts.open(list[i - 1].no); else if (L === 'R') acts.replay(); else if (L === 'C') acts.cap(); else if (L === 'M') acts.mute(); else if (L === 'F') fullscreen(); else if (L === 'G') use(() => { const x = $('#goNo'); x.focus(); x.select(); }); else if (L === 'B') toggleMark(player.no); else if (L === 'Q') solveOne(player.no);
  } else if (view === 'quiz' && run && quizOpen && !run.over) {
    const s = st(), ids = cur().opts.map(o => o.id), id = num ? ids[num - 1] : ids.includes(L) ? L : '';
    if (id && !s.done) return use(() => acts.pick(id));
    if (e.key === 'Enter') use(() => s.done ? moveQ(1) : submit()); else if (code === 'ArrowRight') use(() => moveQ(1)); else if (code === 'ArrowLeft') use(() => moveQ(-1));
    else if (L === 'T') acts.inline(); else if (L === 'G') acts.full(); else if (L === 'Y') use(acts.typing); else if (L === 'S') readQ(true); else if (L === 'K') readQ(false); else if (L === 'X') stopRead(); else if (L === 'P') pause(); else if (L === 'M' || L === 'B') toggleMark(run.list[run.i]); else if (L === 'L' && data.lectures.some(l => l.no === run.list[run.i])) acts.toLec(run.list[run.i]);
  } else if (view === 'word' && wf.mode === 'card') {
    if (code === 'Space') use(acts.flip); else if (num === 1) grade(false); else if (num === 2) grade(true); else if (code === 'ArrowLeft') use(() => wmove(-1)); else if (code === 'ArrowRight') use(() => wmove(1)); else if (L === 'S') { const w = wordSet()[wf.i]; if (w) speak(sayable(w.w), true); }
  }
});
addEventListener('pagehide', () => store.set('progress', progress));
document.addEventListener('visibilitychange', () => { if (document.hidden) { store.set('progress', progress); if (token && pushT) pushProgress(); } else if (player?.playing) navigator.wakeLock?.request('screen').then(w => { wake = w; }).catch(() => { }); });
synth?.addEventListener?.('voiceschanged', () => { if (view === 'setup' && !locked && !document.activeElement?.matches('input,select')) render(); });

(async () => {
  store.set('token', '');
  if (VAULT) { const t = session.get(); if (t) await enter(t); else render(); return; }
  if (courses.length) await openCourse(courses.includes(courseId) ? courseId : courses[0]); else render();
})();
