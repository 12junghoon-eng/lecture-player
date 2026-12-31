// 강의 대본 .txt 를 과목 .json 에 넣는다. 사용: node build_lectures.js 과목.json 대본폴더
const fs = require('fs'), path = require('path'), S = require('../lecture.js');
const [, , file, dir] = process.argv, d = JSON.parse(fs.readFileSync(file, 'utf8'));
const D = Object.fromEntries(fs.readFileSync(path.join(__dirname, 'say_dict.txt'), 'utf8').split(/\r?\n/).filter(Boolean).map(l => l.split('\t')));
let bad = [], n = 0; const by = new Map(d.lectures.map(l => [l.no, l])), seen = new Set();
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.txt')).sort()) {
  const r = S.parse(fs.readFileSync(path.join(dir, f), 'utf8'), d.quiz, D); bad.push(...r.bad);
  for (const l of r.lectures) { if (seen.has(l.no)) bad.push(l.no + '번: 대본이 두 번 있어요'); seen.add(l.no); by.set(l.no, l); n++; }
}
console.log('대본', n, '문제점', bad.length); bad.forEach(b => console.log(' ', b));
if (!bad.length) { d.lectures = [...by.values()].sort((a, b) => a.no - b.no); fs.writeFileSync(file, JSON.stringify(d)); } else process.exit(1);
