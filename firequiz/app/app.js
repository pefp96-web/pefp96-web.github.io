// 소방안전관리자 문제 - 뼈대 (10회차 검토 반영). 화면: 홈·문제풀이·모의고사·결과·오답노트·설정
(() => {
const $app = document.getElementById('app');
const GRADES = ['특급', '1', '2', '3'];
const REVIEW_DAYS = [1, 3, 7]; // 오답 복습 간격(기능명세)
const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const FS = [16, 19, 22];
let cfg = LS.get('cfg', { grade: '2', fs: 0 });
if (!cfg || typeof cfg !== 'object') cfg = { grade: '2', fs: 0 };
if (!GRADES.includes(cfg.grade)) cfg.grade = '2';
if (!(cfg.fs in FS)) cfg.fs = 0;
const SUBJ = [1, 2];
const live = document.getElementById('live');
const say = t => { if (live) { live.textContent = ''; setTimeout(() => live.textContent = t, 30); } };
let bank = {};          // 급수별 문제
let S = null;           // 현재 풀이 상태
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => ymd(new Date());
const gl = g => g === '특급' ? '특급' : g + '급';

async function loadGrade(g) {
  if (bank[g]) return bank[g];
  try {
    const r = await fetch(`data/grade_${g === '특급' ? 's' : g}.json`);
    const j = r.ok ? await r.json() : [];
    bank[g] = (Array.isArray(j) ? j : []).filter(q => q && q.verified && Array.isArray(q.choices) && q.choices.length === 4
      && q.answer >= 1 && q.answer <= 4 && SUBJ.includes(q.subject) && q.law && q.law.name);
  } catch { bank[g] = []; }
  return bank[g];
}
const stat = g => { const v = LS.get('stat_' + g, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
function wrongList(g) {
  const st = stat(g);
  return (bank[g] || []).filter(q => st[q.id] && st[q.id].w > 0 && !st[q.id].done);
}
function dueList(g) {
  const st = stat(g), t = today();
  return wrongList(g).filter(q => (st[q.id].due || t) <= t);
}
function record(g, q, ok) {
  const st = stat(g), s = st[q.id] || { r: 0, w: 0, lv: 0 };
  if (ok) { s.r++; if (s.w > 0 && !s.done && (s.due || today()) <= today()) { s.lv++; if (s.lv >= REVIEW_DAYS.length) s.done = true; } }
  else { s.w++; s.lv = 0; s.done = false; }
  if (s.w > 0 && !s.done) { const d = new Date(); d.setDate(d.getDate() + REVIEW_DAYS[Math.min(s.lv, 2)]); s.due = ymd(d); }
  s.last = today(); st[q.id] = s; LS.set('stat_' + g, st);
}

function topBar(title, left = '', right = '') {
  return `<div class="top">${left || '<span style="width:48px"></span>'}<h1>${esc(title)}</h1>${right || '<span style="width:48px"></span>'}</div>`;
}

async function home() {
  window.AppAds?.hide();
  S = null;
  const g = cfg.grade, qs = await loadGrade(g), w = wrongList(g), mocks = LS.get('mock_' + g, []);
  const avg = mocks.length ? Math.round(mocks.reduce((a, m) => a + m.score, 0) / mocks.length) + '점' : '기록 없음';
  $app.innerHTML = topBar('소방안전관리자 문제', '', '<button class="tbtn" data-go="set" aria-label="설정">설정</button>') +
    `<div class="chips" role="group" aria-label="급수 선택">${GRADES.map(x => `<button class="chip${x === g ? ' on' : ''}" aria-pressed="${x === g}" data-g="${x}">${gl(x)}</button>`).join('')}</div>
    <div class="card"><div class="row"><strong>${gl(g)} 문제</strong><span class="soft">${qs.length}문제</span></div>
    ${qs.length ? '<button class="btn main" data-go="study">문제 풀기</button>' : '<p class="soft" style="margin-top:8px">이 급수 문제는 준비 중입니다.</p>'}</div>
    <div class="grid2" style="margin-top:12px">
    <button class="tile" data-go="study"><strong>과목별 풀기</strong><span class="soft">${qs.length}문제</span></button>
    <button class="tile" data-go="mock"><strong>모의고사</strong><span class="soft">${g === '특급' ? '100문제 · 120분' : '50문제 · 60분'}</span></button>
    <button class="tile" data-go="wrong"><strong>오답노트</strong><span class="soft">틀린 문제 ${w.length} · 오늘 복습 ${dueList(g).length}</span></button>
    <button class="tile" data-go="score"><strong>내 성적</strong><span class="soft">모의고사 평균 ${avg}</span></button></div>
    <div class="card"><strong>합격 기준</strong><p class="soft" style="margin-top:6px">과목마다 40점 이상, 평균 70점 이상 (시행규칙 제22조)</p></div>`;
  focusH1();
}
function focusH1() { const h = $app.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
let timer = 0;
function stopTimer() { clearInterval(timer); timer = 0; }

function start(mode, list) {
  if (!list.length) { toast('풀 문제가 없습니다.'); return; }
  stopTimer();
  S = { mode, list, i: 0, ans: Array(list.length).fill(0), checked: Array(list.length).fill(false), t0: Date.now() };
  if (mode === 'mock') {
    S.limit = Date.now() + (cfg.grade === '특급' ? 120 : 60) * 60000;
    timer = setInterval(() => {
      if (!S || S.mode !== 'mock') return stopTimer();
      const left = S.limit - Date.now(), el = document.getElementById('clock');
      if (left <= 0) { stopTimer(); toast('시간이 끝나 제출합니다.'); return result(); }
      if (el) el.textContent = clock(left);
    }, 1000);
  }
  quiz();
}
function clock(ms) { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function mockSubjects(qs) {
  const per = cfg.grade === '특급' ? 50 : 25;
  return SUBJ.flatMap(n => shuffle(qs.filter(q => q.subject === n)).slice(0, per));
}
function quiz() {
  window.AppAds?.hide();
  const q = S.list[S.i], a = S.ans[S.i], chk = S.checked[S.i], mock = S.mode === 'mock';
  const title = `${gl(q.grade)} · ${q.unit}`;
  const opts = q.choices.map((c, k) => {
    const n = k + 1; let cls = '', tag = '';
    if (chk) { if (n === q.answer) { cls = ' ok'; tag = '<span class="tag">✓ 정답</span>'; } else if (n === a) { cls = ' bad'; tag = '<span class="tag">✕ 내 답</span>'; } }
    else if (mock && n === a) cls = ' sel';
    return `<button class="opt${cls}" data-pick="${n}" aria-pressed="${n === a}"><b>${n}</b><span>${esc(c)}</span>${tag}</button>`;
  }).join('');
  $app.innerHTML = topBar(title, '<button class="tbtn" data-go="home" aria-label="닫기">닫기</button>', `<span class="tbtn" style="display:flex;align-items:center;justify-content:center">${S.i + 1}/${S.list.length}</span>`) +
    (mock ? `<p class="soft" style="text-align:center;margin-bottom:6px">남은 시간 <b id="clock">${clock(S.limit - Date.now())}</b></p>` : '') +
    `<div class="row" style="margin-bottom:8px"><span class="soft">글자 크기</span><div class="fs" role="group" aria-label="글자 크기">${FS.map((f, k) => `<button class="${k === cfg.fs ? 'on' : ''}" style="font-size:${f}px" data-fs="${k}" aria-label="글자 ${['작게', '보통', '크게'][k]}" aria-pressed="${k === cfg.fs}">가</button>`).join('')}</div></div>
    <div class="bar"><i style="width:${Math.round((S.i + 1) / S.list.length * 100)}%"></i></div>
    <div class="card"><div class="row" style="align-items:flex-start"><p class="q" style="font-size:${FS[cfg.fs] + 3}px">${esc(q.q)}</p><button class="spk" data-say aria-label="문제 듣기">🔊</button></div></div>
    ${opts}
    ${chk ? `<div class="card exp" tabindex="-1"><p class="law">근거: ${esc(q.law.name)} ${esc(q.law.article)}</p><p>${esc(q.explain)}</p></div>` : ''}
    <div class="grid2"><button class="btn" data-nav="-1"${S.i ? '' : ' disabled'}>이전</button>
    <button class="btn main" data-nav="1">${S.i === S.list.length - 1 ? (mock ? '제출' : '결과 보기') : '다음 문제'}</button></div>`;
}
function pick(n) {
  if (S.checked[S.i]) return;
  S.ans[S.i] = n;
  const q = S.list[S.i];
  if (S.mode !== 'mock') { S.checked[S.i] = true; record(q.grade, q, n === q.answer); }
  quiz();
  if (S.mode !== 'mock') { say(n === q.answer ? '정답입니다.' : `오답입니다. 정답은 ${q.answer}번입니다.`); $app.querySelector('.exp')?.focus(); }
  else say(`${n}번을 골랐습니다.`);
}
function nav(d) {
  const ni = S.i + d;
  if (ni >= S.list.length) {
    const left = S.ans.filter(a => !a).length;
    if (S.mode === 'mock' && left && !confirm(`안 푼 문제 ${left}개가 있습니다. 제출할까요?`)) return;
    return result();
  }
  if (ni >= 0) { S.i = ni; quiz(); focusH1(); }
}
function result() {
  stopTimer();
  const g = S.list[0].grade, mock = S.mode === 'mock';
  if (mock) S.list.forEach((q, k) => { S.checked[k] = true; record(g, q, S.ans[k] === q.answer); });
  // 시행규칙 제22조: 과목마다 100점 만점 40점 이상 + 전 과목 평균 70점 이상. 반올림은 표시에만.
  const subj = Object.fromEntries(SUBJ.map(n => [n, { unit: n + '과목', n: 0, ok: 0 }]));
  S.list.forEach((q, k) => { const s = subj[q.subject]; if (!s) return; s.n++; if (S.ans[k] === q.answer) s.ok++; });
  const ss = Object.values(subj).map(s => ({ ...s, raw: s.n ? s.ok / s.n * 100 : 0, none: !s.n })).map(s => ({ ...s, sc: Math.round(s.raw) }));
  const lack = ss.some(s => s.none);
  const avgRaw = ss.reduce((a, s) => a + s.raw, 0) / ss.length;
  const score = Math.round(avgRaw);
  const pass = !lack && avgRaw >= 70 && ss.every(s => s.raw >= 40);
  if (mock && !lack) { let m = LS.get('mock_' + g, []); if (!Array.isArray(m)) m = []; m.unshift({ d: today(), score, pass }); LS.set('mock_' + g, m.slice(0, 20)); }
  const wrong = S.list.filter((q, k) => S.ans[k] !== q.answer).length;
  $app.innerHTML = topBar('결과', '<button class="tbtn" data-go="home" aria-label="홈으로">홈</button>') +
    `<div class="card" style="text-align:center"><p class="soft">${mock ? '모의고사' : '연습'} · ${gl(g)}</p><p class="big">${lack ? '-' : score + '점'}</p>
    <p style="font-weight:700;color:var(${pass ? '--ok' : '--bad'})">${lack ? '판정 불가: 문항 없는 과목이 있습니다' : pass ? '✓ 합격 기준 통과' : '✕ 합격 기준 미달'}</p>
    <p class="soft">과목마다 40점 이상, 평균 70점 이상</p></div>
    <div class="card"><strong>과목별</strong>${ss.map(s => `<div class="sb"><div class="row"><span>${esc(s.unit)}</span><span>${s.none ? '문항 없음' : s.sc + '점'}</span></div><div class="bar"><i class="${s.sc >= 40 ? 'ok' : 'bad'}" style="width:${s.sc}%"></i></div></div>`).join('')}</div>
    <button class="btn main" data-go="wrong">틀린 ${wrong}문제 오답노트에서 보기</button><button class="btn" data-go="home">홈으로</button>`;
  S = null; focusH1(); window.AppAds?.show('result');
  say(lack ? '판정 불가' : `${score}점, ${pass ? '합격 기준 통과' : '합격 기준 미달'}`);
}
function wrongView() {
  window.AppAds?.show('wrong');
  const g = cfg.grade, st = stat(g), list = wrongList(g), due = dueList(g);
  $app.innerHTML = topBar('오답노트', '<button class="tbtn" data-go="home" aria-label="뒤로">뒤로</button>') +
    `<div class="card"><div class="row"><strong>오늘 복습 ${due.length}문제</strong><span class="soft">1·3·7일 간격</span></div>
    <button class="btn main" data-go="review"${due.length ? '' : ' disabled'}>오늘 복습 시작</button></div>` +
    (list.length ? list.map(q => `<button class="card wcard" data-one="${q.id}"><p style="font-weight:600">${esc(q.q)}</p><p class="soft" style="margin-top:6px">틀림 ${st[q.id].w}회 · 다음 복습 ${st[q.id].due}</p></button>`).join('')
      : '<p class="soft" style="margin-top:16px;text-align:center">틀린 문제가 없습니다.</p>');
  focusH1();
}
function scoreView() {
  window.AppAds?.hide();
  const g = cfg.grade, m = LS.get('mock_' + g, []);
  $app.innerHTML = topBar('내 성적', '<button class="tbtn" data-go="home" aria-label="뒤로">뒤로</button>') +
    (m.length ? m.map(x => `<div class="card row"><span>${x.d}</span><strong style="color:var(${x.pass ? '--ok' : '--bad'})">${x.score}점 ${x.pass ? '합격' : '불합격'}</strong></div>`).join('') : '<p class="soft" style="margin-top:16px;text-align:center">모의고사 기록이 없습니다.</p>');
  focusH1();
}
function setView() {
  window.AppAds?.hide();
  $app.innerHTML = topBar('설정', '<button class="tbtn" data-go="home" aria-label="뒤로">뒤로</button>') +
    `<div class="card"><strong>글자 크기</strong><div class="fs" style="margin-top:8px">${FS.map((f, k) => `<button class="${k === cfg.fs ? 'on' : ''}" style="font-size:${f}px" data-fs="${k}" aria-label="글자 ${['작게', '보통', '크게'][k]}" aria-pressed="${k === cfg.fs}">가</button>`).join('')}</div></div>
    <div class="card"><strong>기록 지우기</strong><p class="soft">${gl(cfg.grade)} 풀이 기록과 오답노트를 지웁니다.</p><button class="btn" data-reset>지우기</button></div>
    ${window.AppAds?.privacyRequired?.() ? '<div class="card"><strong>광고 개인정보 설정</strong><p class="soft">맞춤 광고 동의를 바꿉니다.</p><button class="btn" data-privacy>설정 열기</button></div>' : ''}
    <p class="soft" style="margin-top:16px">문제의 정답 근거는 국가법령정보센터 원문 조항입니다. 개발: 안전관리자노트</p>`;
  focusH1();
}
function toast(t) { say(t); const d = document.createElement('div'); d.textContent = t; d.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#1F2328;color:#fff;padding:12px 16px;border-radius:12px;font-size:15px'; document.body.append(d); setTimeout(() => d.remove(), 1800); }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

let busy = 0;
$app.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (Date.now() - busy < 350) return; busy = Date.now();
  const d = b.dataset;
  if (d.g) { cfg.grade = d.g; LS.set('cfg', cfg); return home(); }
  if (d.pick) return pick(+d.pick);
  if (d.nav) return nav(+d.nav);
  if (d.fs) { cfg.fs = +d.fs; LS.set('cfg', cfg); return S ? quiz() : setView(); }
  if ('say' in d && 'speechSynthesis' in window) { const q = S.list[S.i]; const u = new SpeechSynthesisUtterance(q.q + ' ' + q.choices.map((c, k) => (k + 1) + '번 ' + c).join(', ')); u.lang = 'ko-KR'; speechSynthesis.cancel(); speechSynthesis.speak(u); return; }
  if ('privacy' in d) { window.AppAds?.privacyOptions(); return; }
  if ('reset' in d) { localStorage.removeItem('stat_' + cfg.grade); localStorage.removeItem('mock_' + cfg.grade); toast('지웠습니다.'); return; }
  if (d.one) return start('review', (bank[cfg.grade] || []).filter(q => q.id === d.one));
  const qs = bank[cfg.grade] || [];
  switch (d.go) {
    case 'home': stopTimer(); return home();
    case 'study': return start('study', qs);
    case 'mock': return start('mock', mockSubjects(qs));
    case 'wrong': S = null; return wrongView();
    case 'review': return start('review', dueList(cfg.grade));
    case 'score': return scoreView();
    case 'set': return setView();
  }
});
home();
})();
