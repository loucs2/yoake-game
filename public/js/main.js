import { B, fmt, fmtTime } from '/shared/big.js';
import { RES, RES_INFO, EQUIP, EQ, UP, UPGRADES, SECTIONS, STEPS, FIRST_STEPS, CARD, PERK, xpNeed, RELIC_NAMES, POWER_KEYS, GEAR_KINDS, DRONE_JOBS, HEAT, RECAST_MIN, recastMult, TRADES, BOXES, NIGHT, STARS, STAMPS, NEXT_TIER_NEED, TIER_SEC, QUESTS, BEAST, beastForm, CHESTS, SKY, LENGTHS, ACHS, ACH_BONUS } from '/shared/data.js';
import { eqCost, eqMax, eqVisible, visibleUpgrades, nextMilestone, prevMilestone, milestoneCount, stepNeed, tapOf, skillCd, powerMax, gearCost, gearBonus, neighbors, tailwind, unlockOf } from '/shared/calc.js';
import { net, enter, act, leave, send, store } from './net.js';
import { $, h, icon, set, cls, css, list, hold, toast, copy } from './ui.js';
import { Scene, HUES, RC } from './scene.js';
import { sfx, snd, setSnd, wakeAudio } from './audio.js';
import { qrSvg } from './qr.js';
import { startPad, PAD_KEYS, PAD_RAFT } from './pad.js';
import { icon as art } from './art.js';
import { talkBoard, rod, catchCard, dexGrid } from './chat.js';
import { FISHES } from '/shared/fish.js';
import { EV } from './events.js';
import { startRaft, stopRaft, raftOn, raftFx, raftHowto, render as raftRender, mainAct } from './raft.js';
import { GUIDES, guideCard, dropGuide, inline, allGuides } from './guide.js';
import { banner, bump, buzz, coins, confetti, mid, rain, reveal, sparks } from './juice.js';

const app = $('#app');
let scene, G = null, tab = 'stage', qty = 1, seenKeys = store.get('yoake.seen', {});
const nm = (id) => net.s?.players[id]?.name ?? 'だれか';

// ---- 拡大・選択の防止 ----
for (const k of ['gesturestart', 'gesturechange']) document.addEventListener(k, (e) => e.preventDefault());
let lastEnd = 0; document.addEventListener('touchend', (e) => { const n = Date.now(); if (n - lastEnd < 320 && !e.target.closest('input,button')) e.preventDefault(); lastEnd = n; }, { passive: false });
document.addEventListener('dblclick', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input,.sel')) e.preventDefault(); });
for (const k of ['pointerdown', 'keydown']) document.addEventListener(k, wakeAudio, { capture: true });

// ==================== 入口 ====================
function title(msg = '') {
  G = null; stopRaft(); dropGuide(); document.body.dataset.view = 'title';
  const last = net.session(), inv = new URLSearchParams(location.search).get('r') || '';
  const name = h('input', { id: 'name', maxlength: 10, placeholder: '10文字まで', autocomplete: 'nickname', value: store.get('yoake.name', '') || '' });
  const code = h('input', { id: 'code', maxlength: 16, placeholder: '例: ほたる-482', autocomplete: 'off', autocapitalize: 'off' });
  const make = h('input', { id: 'mkcode', maxlength: 16, placeholder: '空欄ならおまかせ', autocomplete: 'off', autocapitalize: 'off' });
  let len = store.get('yoake.len', 'short'); const lens = h('div.lens', { role: 'radiogroup', 'aria-label': '1周の長さ' }, Object.entries(LENGTHS).map(([k, L]) => h('button', { id: 'len-' + k, 'data-k': k, onclick: () => { len = k; store.set('yoake.len', k); pickLen(); } }, h('b', { text: L.name }), h('small', { text: L.desc })))), pickLen = () => [...lens.children].forEach((b) => cls(b, 'on', b.dataset.k === len)); pickLen();
  let game = 'raft'; const lensL = h('div.lab', {}, h('b', { text: '1周の長さ' }), lens), pickGame = () => { [...games.children].forEach((b) => cls(b, 'on', b.dataset.k === game)); cls(lensL, 'hide', game === 'raft'); };
  const games = h('div.games', { role: 'radiogroup', 'aria-label': '遊ぶゲーム' }, [['raft', 'いかだで釣り(新しい)', 'だべりながら釣る。約1時間'], ['kikan', '装置を直す(前のゲーム)', '設備を買って増やす']].map(([k, a, b]) => h('button', { id: 'game-' + k, 'data-k': k, onclick: () => { game = k; pickGame(); } }, h('b', { text: a }), h('small', { text: b })))); pickGame();
  const tok = h('input', { id: 'tok', maxlength: 20, placeholder: '12文字のコード', autocomplete: 'off', autocapitalize: 'characters' });
  const err = h('p.err', { id: 'err', role: 'alert', text: msg });
  const go = (m) => { const n = name.value.trim(); if (m.t !== 'resume') { if (!n) { set(err, '先に名前を入れてください'); name.focus(); return; } store.set('yoake.name', n); m.name = n; } set(err, 'つないでいます…'); enter(m); };
  const pane = h('div.pane');
  const tabs = { join: ['合言葉で入る', () => [inv && h('p.note', { text: '招待リンクから開いています。名前を入れて「入る」を押してください。' }), !inv && h('label', {}, '合言葉', code), h('button.big.pri', { id: 'btn-join', onclick: () => go({ t: 'join', code: inv || code.value }) }, '入る')]], make: ['部屋を作る', () => [games, lensL, h('label', {}, '合言葉を決める', make), h('button.big.pri', { id: 'btn-make', onclick: () => go({ t: 'create', code: make.value, len, game }) }, '部屋を作る')]], tok: ['引き継ぎ', () => [h('p.note', { text: '別の端末の「メニュー」に出ている引き継ぎコードを入れると、同じデータで続けられます。' }), h('label', {}, '引き継ぎコード', tok), h('button.big.pri', { id: 'btn-tok', onclick: () => go({ t: 'resume', token: tok.value }) }, '引き継ぐ')]] };
  const bar = h('div.seg', { role: 'tablist' }); let cur = inv ? 'join' : 'make';
  const nameL = h('label', {}, 'あなたの名前', name);
  const show = (k) => { cur = k; [...bar.children].forEach((b) => cls(b, 'on', b.dataset.k === k)); cls(nameL, 'hide', k === 'tok'); pane.replaceChildren(...tabs[k][1]().filter(Boolean)); };
  for (const k of ['make', 'join', 'tok']) bar.append(h('button', { 'data-k': k, id: 'tab-' + k, onclick: () => show(k) }, tabs[k][0]));
  const card = h('div.tcard', {}, last?.token && h('button.big.cont', { id: 'btn-cont', onclick: () => { net.token = last.token; set(err, 'つないでいます…'); enter(null); } }, h('b', { text: 'つづきから' }), h('small', { text: `${last.name} / 合言葉「${last.code}」` })), nameL, bar, pane, err);
  card.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') $('.pane .pri', card)?.click(); });
  show(cur);
  app.replaceChildren(h('main.title', {}, h('div.sky', { 'aria-hidden': 'true' }, h('i.sunrise')), h('header', {}, h('h1', { text: 'よあけいかだ' }), h('p.lead', { text: 'だべりながら釣りをして、朝をめざそう。1人でも、9人まで一緒でも。' })), card));
}

// ==================== ゲーム画面 ====================
const mode = () => (innerWidth >= 1200 ? 'wide' : innerWidth >= 600 ? 'mid' : 'phone');
function build() {
  document.body.dataset.view = 'game'; G = { mech: {} };
  const R = (k) => { const amt = h('b.amt', { text: '0' }), rate = h('span.rate'); G['r_' + k] = { el: h('div.res.' + k, { id: 'res-' + k }, icon(k), h('div', {}, h('span.rn', { text: RES_INFO[k].name }), amt), rate), amt, rate }; return G['r_' + k].el; };
  G.night = h('b'); G.net = h('span.net', { text: '再接続中…' });
  const top = h('header.top', {}, h('div.ttl', {}, G.night, G.net), h('button.mini', { id: 'btn-invite', onclick: invite }, '招待'), h('button.mini', { id: 'btn-menu', onclick: menu }, 'メニュー'));
  const res = h('div.ress', {}, RES.map(R));
  // 舞台
  const cv = h('canvas', { id: 'cv', 'aria-label': 'よあけ機関。タップで資源を得る' });
  G.hint = h('button.hint', { id: 'hint', onclick: () => { if (G.hint._to) go(G.hint._to); } }); G.quest = h('div.quests', { id: 'quests' }); G.topBox = h('div.stop', {}, G.hint, G.quest); G.buffs = h('div.buffs'); G.chain = h('div.chain'); G.ev = h('div.ev', { id: 'ev' }); G.inv = h('div.inv', { id: 'inv' }, h('div', {}, h('b'), h('small')), h('button', { id: 'inv-go', onclick: () => G.inv._f?.() })); G.topBox.prepend(G.inv); G.talk = talkBoard({ onDex: dex, onChange: () => render() }); G.rod = rod();
  const stage = h('section.stage', { id: 'stage' }, cv, G.topBox, G.buffs, G.ev, G.chain, G.talk.dex, G.talk.opener, G.talk.el, G.rod.el);
  // 修復
  G.goalT = h('b'); G.goalE = h('span.eta'); G.goalB = RES.map((k) => { const f = h('i.f'), g = h('i.g'), t = h('span'); return { k, f, g, t, el: h('div.gb.' + k, {}, g, f, icon(k), t) }; });
  G.pour = h('button.pour.pri', { id: 'btn-pour' }, '注ぐ', h('i.pb', { text: 'X' })); hold(G.pour, () => { if (!act('pour')) return false; sfx('pour'); }, { every: 130, min: 70 });
  const goal = h('div.goal', { id: 'goal' }, h('div.gi', {}, h('div.gt', {}, G.goalT, G.goalE), h('div.gbs', {}, G.goalB.map((x) => x.el))), G.pour);
  G.goal = goal;
  // 手元
  G.skill = h('button.skill', { id: 'btn-skill', onclick: doSkill }, G.skN = h('b'), G.skT = h('small'), h('i.pb', { text: 'Y' })); G.tap = h('button.tap', { id: 'btn-tap' }, G.tapN = h('b'), G.tapA = h('small'), h('i.pb.pa', { text: 'A' }), h('i.pb.pz', { text: 'ZR' })); G.role = h('button.role', { id: 'btn-role', onclick: roleMenu }, G.roleI = h('span.ri'), G.roleN = h('small'), h('i.pb', { text: '−' }));
  tapper(G.tap); tapper(cv);
  G.fvI = h('i'); G.fvT = h('b'); G.fv = h('div.fv', { id: 'fever' }, G.fvI, G.fvT); const dock = h('div.dock', {}, G.fv, G.skill, G.tap, G.role);
  G.chest = h('button.chest', { id: 'chest', 'aria-label': '宝箱を開ける', onclick: openChest }, art('c2', 64), h('span', { text: '押して!' }));
  G.evgo = h('button.evgo', { id: 'evgo', onclick: () => go('stage') });
  // 一覧
  G.panel = { eq: h('section.panel.p-eq', { id: 'p-eq' }), up: h('section.panel.p-up', { id: 'p-up' }), mech: h('section.panel.p-mech', { id: 'p-mech' }), crew: h('section.panel.p-crew', { id: 'p-crew' }) };
  buildEq(); buildUp(); buildMech(); buildCrew();
  G.nav = {}; const nav = h('nav.nav', {}, [['stage', '装置'], ['eq', '設備'], ['up', '強化'], ['mech', '仕掛け'], ['crew', '仲間']].map(([k, t]) => (G.nav[k] = h('button', { 'data-k': k, id: 'nav-' + k, onclick: () => go(k) }, h('span', { text: t }), h('i.badge')))));
  G.sheet = h('div.sheet', { id: 'sheet' });
  app.replaceChildren(h('div.game', { id: 'game' }, top, res, stage, G.panel.eq, h('div.side', {}, nav, G.panel.up, G.panel.mech), G.panel.crew, G.evgo, goal, dock, G.chest, G.sheet));
  dropGuide(); scene = new Scene(cv); go(tab, true);
}
function go(k, quiet) {
  const m = mode(); if (m === 'wide' && (k === 'eq' || k === 'stage')) k = tab === 'stage' || tab === 'eq' ? 'up' : tab; if (m === 'mid' && k === 'stage') k = 'eq';
  tab = k; $('#game').dataset.tab = k; for (const n in G.nav) cls(G.nav[n], 'on', n === k); if (!quiet) render(); G.panel[k]?.scrollTo?.(0, 0);
}
addEventListener('resize', () => G && go(tab, true));

// ---- タップ ----
let buyN = 0, buyAt = 0, upAt = null; // 続けて買った数と、最後に押した強化の場所
const COMBO = [25, 60, 100, 150, 200, 300];
function openChest() { const c = net.s?.chest; if (!c || G.chest._o === c.id) return false; G.chest._o = c.id; act('chest', { id: c.id }); sfx('up'); buzz(15); return true; }
let pend = 0, taps = 0;
function oneTap(x, y) {
  const s = net.s, me = net.me(); if (!s || !me) return false;
  const e = s.event, now = net.now(); if (s.ignite) { if (!s.ignite.hit[net.pid]) { act('ignite'); sfx('skill', 3); scene.burst(40, HUES[me.hue]); } return; }
  if (e?.type === 'sync' && now > e.start && now < e.end) { sync(); return; }
  if (++taps > 14) return; // 1秒に送る回数を抑える(上限はサーバーでも確かめる)
  const n = (scene.combo = scene.comboT > 0 ? scene.combo + 1 : 1); scene.comboT = 1.3; pend++; sfx('tap', me.role, me.hot, n); scene.tapFx(me.role, x, y);
  if (COMBO.includes(n) || (n > 300 && n % 100 === 0)) { sfx('combo', COMBO.indexOf(n) + 1); buzz(20); scene.burst(16 + Math.min(40, n / 5), '#ffe39a', null, null, 1.3); if (n >= 100) banner(`${n}連打!`, '', { ms: 900 }); }
  if (n % 6 === 0 && scene.cv.offsetParent && getComputedStyle(scene.cv).visibility === 'visible') { const r = scene.cv.getBoundingClientRect(), g = scene.geo; coins([r.left + (x ?? g.x), r.top + (y ?? g.y)], me.role, 2); }
  scene.float('+' + fmt(tapOf(me, s.rt.taps[me.role])), RC[me.role], false, x !== undefined ? x + (Math.random() - 0.5) * 40 : null, y !== undefined ? y - 24 : null);
}
setInterval(() => { taps = Math.max(0, taps - 3); }, 250);
setInterval(() => { if (pend) { act('tap', { n: Math.min(30, pend) }); pend = 0; } }, 120);
function tapper(el) {
  hold(el, (rep, e) => { if (el.tagName === 'CANVAS' && e) { const r = el.getBoundingClientRect(); el._p = [e.clientX - r.left, e.clientY - r.top]; } if (!rep && el.tagName === 'CANVAS' && el._p) { const o = scene.hitSpot(...el._p); if (o) { act('spot'); sfx(o.gold ? 'prize' : 'combo', o.gold ? 1 : Math.min(5, 1 + (scene.spN % 5))); buzz(o.gold ? [20, 20, 40] : 14); scene.burst(o.gold ? 40 : 16, o.gold ? '#ffd75a' : '#fff3cf', o.x, o.y, 1.3); scene.pulse = 1; return; } } oneTap(...(el.tagName === 'CANVAS' && el._p ? el._p : [])); }, { now: true, first: 420, every: 240, min: 240, gain: 1 });
}
let spaceHeld = 0;
addEventListener('keydown', (e) => { if (!G || e.target.closest('input') || $('.modal')) return; if (e.code === 'Space') { e.preventDefault(); if (!e.repeat || Date.now() - spaceHeld > 240) { spaceHeld = Date.now(); if (e.repeat || !(G.rod.pull() || openChest())) oneTap(); } } if (e.code === 'KeyQ' && !e.repeat) doSkill(); });
function doSkill() { const me = net.me(), s = net.s; if (!s?.un.skill) { toast('装置を直すと使えるようになります'); return; } if (net.now() < me.skillAt) { sfx('no'); return; } act('skill'); }
function roleMenu() {
  const s = net.s, me = net.me(), wait = Math.ceil((me.roleAt - net.now()) / 1000);
  const n = (k) => Object.values(s.players).filter((p) => p.online && p.role === k).length;
  modal('役割をかえる', [h('p.note', { text: wait > 0 ? `あと${wait}秒で、また変えられます。` : 'タップで得る資源と特技が変わります。3つの役割がそろうと、全生産+20%。いない役割は助手ロボが手伝います。' }),
    ...RES.map((k) => h('button.rolebtn.' + k + (me.role === k ? '.on' : ''), { id: 'role-' + k, disabled: !s.un[k] || (wait > 0 && me.role !== k), onclick: () => { if (me.role !== k) { act('role', { r: k }); sfx('up'); } close(); } }, icon(k, 'ic l'), h('div', {}, h('b', { text: s.un[k] ? `${RES_INFO[k].roleLong}(いま${n(k)}人)` : `${RES_INFO[k].roleLong}(まだ開いていない)` }), h('small', { text: `特技「${RES_INFO[k].skill}」: ${RES_INFO[k].skillDesc}` }))))]);
}

// ---- 設備 ----
function buildEq() {
  const q = h('div.seg.qty', {}, [1, 10, 'max'].map((n) => h('button', { 'data-n': n, onclick: () => { qty = n; [...q.children].forEach((b) => cls(b, 'on', b.dataset.n === String(n))); renderEq(); } }, n === 'max' ? 'まとめて' : '×' + n))); q.children[0].classList.add('on');
  G.eqList = Object.fromEntries(RES.map((k) => [k, h('div.rows')]));
  G.eqSec = Object.fromEntries(RES.map((k) => [k, h('div.line.' + k, {}, h('h3', {}, icon(k), RES_INFO[k].name + 'を増やす設備'), G.eqList[k])]));
  G.panel.eq.append(h('div.phead', {}, h('h2', { text: '設備' }), q), ...RES.map((k) => G.eqSec[k]));
}
function eqN(e) { const s = net.s, own = s.eq[e.id] || 0; return qty === 'max' ? Math.max(1, eqMax(e.id, own, s.res[e.res], myCost())) : qty; }
const myCost = () => net.s.rt.cost * Math.pow(0.96, (net.me()?.perks || []).filter((x) => x === 'deal').length);
function renderEq() {
  const s = net.s;
  for (const k of RES) {
    cls(G.eqSec[k], 'hide', !s.un[k]); if (!s.un[k]) continue;
    list(G.eqList[k], EQUIP.filter((e) => e.line === k && eqVisible(s, e)), (e) => e.id, (e) => {
      const o = {}; const el = h('button.row.' + e.line, { id: 'eq-' + e.id }, h('span.cnt.pic', {}, art(e.id, 40), o.c = h('b')), h('span.mid', {}, o.n = h('b', { text: e.name }), o.d = h('small'), h('span.bar', {}, o.b = h('i'))), h('span.cost', {}, o.i = icon(e.res), o.p = h('b'), o.q = h('small'))); el.o = o;
      hold(el, () => { const s2 = net.s; if (eqVisible(s2, e) !== 'open') { sfx('no'); toast(lockText(e)); return false; } const n = eqN(e); if (s2.res[e.res].lt(eqCost(e.id, s2.eq[e.id] || 0, n, myCost()))) { sfx('no'); el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); return; } act('buy', { id: e.id, n: qty === 'max' ? 'max' : n }); });
      return el;
    }, (el, e) => {
      const o = el.o, own = s.eq[e.id] || 0, open = eqVisible(s, e) === 'open'; cls(el, 'lock', !open);
      if (!open) { set(o.c, '?'); set(o.n, e.name); set(o.d, lockText(e)); set(o.p, ''); set(o.q, ''); css(o.i, 'display', 'none'); css(o.b, 'width', '0%'); cls(el, 'can', false); return; }
      css(o.i, 'display', ''); const n = eqN(e), cost = eqCost(e.id, own, n, myCost()), nx = nextMilestone(own), pv = prevMilestone(own);
      set(o.c, own); set(o.d, own ? `${fmt(s.rt.each[e.id].mul(own))}/秒 ・ あと${nx - own}で生産×2` : e.desc); css(o.b, 'width', ((own - pv) / (nx - pv)) * 100 + '%'); set(o.p, fmt(cost)); set(o.q, `×${n}`); cls(el, 'can', s.res[e.res].gte(cost)); cls(el, 'near', nx - own <= n && s.res[e.res].gte(cost));
    });
  }
}
const lockText = (e) => (net.s.sec < TIER_SEC[e.tier] ? `「${SECTIONS[TIER_SEC[e.tier] - 1].name}」を直すと設計図が手に入る` : `${EQ[e.line[0] + (e.tier - 1)].name}を${NEXT_TIER_NEED}個にすると開く`);

// ---- 強化 ----
function buildUp() { G.upAll = h('button.mini2', { id: 'btn-upall', onclick: () => { const s = net.s, r = { ...s.res }; let n = 0; for (const u of visibleUpgrades(s).sort((a, b) => a.cost - b.cost)) if (r[u.res].gte(u.cost)) { r[u.res] = r[u.res].sub(u.cost); act('up', { id: u.id }); n++; } if (!n) sfx('no'); } }, '買える物をすべて買う'); G.upList = h('div.rows'); G.upSoonT = h('h3', { text: 'もうすぐ出る強化' }); G.upSoon = h('div.rows'); G.upDone = h('p.note'); G.panel.up.append(h('div.phead', {}, h('h2', { text: '強化' }), G.upAll), G.upList, G.upSoonT, G.upSoon, G.upDone); }
function renderUp() {
  const s = net.s, us = visibleUpgrades(s).sort((a, b) => (s.res[b.res].gte(b.cost) - s.res[a.res].gte(a.cost)) || s.rt.rate[a.res].max(1e-9).mul(b.cost).cmp(s.rt.rate[b.res].max(1e-9).mul(a.cost)) * -1);
  list(G.upList, us, (u) => u.id, (u) => { const o = {}; const el = h('button.row.up', { id: 'up-' + u.id, onclick: () => { upAt = mid(el); if (net.s.res[u.res].lt(u.cost)) { sfx('no'); el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); } else act('up', { id: u.id }); } }, h('span.mid', {}, h('b', { text: u.name }), h('small', { text: u.desc }), h('span.bar', {}, o.b = h('i'))), h('span.cost', {}, icon(u.res), h('b', { text: fmt(u.cost) }), o.t = h('small'))); el.o = o; return el; },
    (el, u) => { const can = s.res[u.res].gte(u.cost); cls(el, 'can', can); css(el.o.b, 'width', Math.min(100, s.res[u.res].div(u.cost).num() * 100).toFixed(1) + '%'); const r = s.rt.rate[u.res]; set(el.o.t, can ? '買える' : r.m > 0 ? 'あと' + fmtTime(B(u.cost).sub(s.res[u.res]).div(r).num()) : ''); });
  const soon = soonUps(s); cls(G.upSoonT, 'hide', !soon.length);
  list(G.upSoon, soon, (x) => x.u.id, ({ u }) => { const o = {}, el = h('div.row.up.lock', {}, h('span.mid', {}, h('b', { text: u.name }), o.d = h('small'), h('span.bar', {}, o.b = h('i')))); el.o = o; return el; }, (el, x) => { set(el.o.d, `${EQ[x.u.eq].name}があと${x.left}個で出る(生産×2)`); css(el.o.b, 'width', (1 - x.left / x.u.need) * 100 + '%'); });
  set(G.upDone, `手に入れた強化 ${Object.keys(s.upg).length}`); cls(G.upAll, 'hide', us.filter((u) => s.res[u.res].gte(u.cost)).length < 2);
}

const soonUps = (s) => UPGRADES.filter((u) => u.kind === 'eq' && !s.upg[u.id] && s.un[EQ[u.eq].line] && eqVisible(s, EQ[u.eq]) === 'open' && u.need > (s.eq[u.eq] || 0) && UPGRADES.filter((v) => v.eq === u.eq && v.need < u.need).every((v) => v.need <= (s.eq[u.eq] || 0))).map((u) => ({ u, left: u.need - (s.eq[u.eq] || 0) })).sort((x, y) => x.left - y.left).slice(0, 4); // いちばん近い「まだ出ていない強化」
// ---- 仕掛け(新要素) ----
const mech = (key, name, make) => ({ key, name, make });
const MECH = [
  mech('exp', '遠征', (b, o) => { o.act = h('div.rows'); o.of = h('div.rows'); o.t = h('p.note'); b.append(o.act, o.t, o.of); return () => {
    const s = net.s, now = net.now(), slots = s.sec >= 5 ? 2 : 1;
    list(o.act, s.exp.active, (x) => x.end + x.dest, (x) => { const e = h('div.exping', {}, h('b', { text: x.dest + 'へ遠征中' }), e2(), h('span.bar', {}, h('i'))); function e2() { return h('small'); } return e; }, (e, x) => { set(e.children[1], `あと${fmtTime((x.end - now) / 1000)} ・ ${expText(x)}`); css(e.children[2].firstChild, 'width', Math.min(100, ((now - x.start) / (x.end - x.start)) * 100) + '%'); });
    const free = slots - s.exp.active.length; set(o.t, free > 0 ? '行き先をえらんで送り出そう。' : '帰ってくるまで、次は送り出せません。');
    list(o.of, s.exp.offers.map((x, i) => ({ ...x, i })), (x) => x.dest + x.dur + x.i + (x.type || x.sec), (x) => h('button.row.pick', { onclick: () => act('exp', { i: x.i }) }, h('span.mid', {}, h('b', { text: x.dest }), h('small', { text: expText(x) })), h('span.cost', {}, h('b', { text: fmtTime(x.dur) }), h('small', { text: `成功${Math.round(x.chance * 100)}%` }))), (e) => { e.disabled = free <= 0; }); }; }),
  mech('power', '配電盤', (b, o) => { o.t = h('p.note'); o.rows = POWER_KEYS.map((k) => { const v = h('b'), pip = h('span.pips'); return { k, v, pip, el: h('div.pw', {}, h('span.pn', { text: k === 'tap' ? 'タップ' : RES_INFO[k].name }), h('button.sq', { 'aria-label': '減らす', onclick: () => act('power', { k, d: -1 }) }, '−'), h('span.pc', {}, v, pip), h('button.sq', { 'aria-label': '増やす', onclick: () => act('power', { k, d: 1 }) }, '+')) }; }); b.append(o.t, ...o.rows.map((r) => r.el), h('p.note', { text: '1つに6以上集めるとさらに×1.4。鉱石・部品・知識を同じ数(2以上)にすると「調和」で全生産×1.25。' })); return () => { const p = net.s.power, max = powerMax(net.s), used = POWER_KEYS.reduce((a, k) => a + p[k], 0), har = p.ore === p.parts && p.parts === p.know && p.ore >= 2; set(o.t, `残りの電力 ${max - used} / ${max}${har ? ' ・ 調和が効いている!' : ''}`); for (const r of o.rows) { set(r.v, `×${((1 + 0.25 * p[r.k]) * (p[r.k] >= 6 ? 1.4 : 1)).toFixed(2)}`); set(r.pip, '●'.repeat(Math.min(10, p[r.k])) + (p[r.k] > 10 ? '+' + (p[r.k] - 10) : '') || '—'); } }; }),
  mech('beast', '夜の獣', (b, o) => { o.t = h('p.note'); o.l = h('div.rows'); o.w = h('p.note'); b.append(o.t, o.w, o.l); return () => {
    const s = net.s, w = s.beast.readyAt - net.now(), busy = s.beast.fight || s.event || s.ignite || w > 0; set(o.t, `45秒のあいだ、全員でタップや特技で追い払う。相手を選んで挑もう。これまで${s.beast.lv}体(全生産×${s.beast.all.toFixed(2)}、タップ×${s.beast.tap.toFixed(2)})`); set(o.w, s.beast.fight ? '戦っている!' : s.event ? 'イベントのあとで挑める' : w > 0 ? `気配を探している… ${Math.ceil(w / 1000)}秒` : '2体の気配がする');
    list(o.l, s.beast.next.map((id, i) => ({ id, i })), (x) => x.i + x.id, (x) => h('button.row.pick', { id: 'beast-' + x.i, onclick: () => act('beast', { i: x.i }) }, h('span.mid', {}, h('b'), h('small', { text: BEAST[x.id].desc }), h('small.prize', { text: '勝つと: ' + BEAST[x.id].prize }))), (e, x) => { e.disabled = !!busy; set(e.firstChild.firstChild, `${BEAST[x.id].name} 強さ${s.beast.lv + 1}${s.beast.hurtId === x.id ? `(傷${Math.round(s.beast.hurt * 100)}%)` : ''}`); }); }; }),
  mech('gears', '歯車盤', (b, o) => { o.sel = null; o.t = h('p.note'); o.cells = Array.from({ length: 9 }, (_, i) => h('button.gear', { 'aria-label': `歯車のマス${i + 1}`, onclick: () => { const c = net.s.gears.cells; if (o.sel === null) { if (c[i]) o.sel = i; } else if (o.sel === i) o.sel = null; else { act('gearMove', { from: o.sel, to: i }); sfx('buy', 4); o.sel = null; } o.up(); } })); o.buy = h('button.big.pri', { id: 'btn-gear', onclick: () => act('gearBuy') }); o.drop = h('button.big', { onclick: () => { if (o.sel !== null) { act('gearDrop', { i: o.sel }); o.sel = null; } } }, '選んだ歯車を捨てる'); b.append(o.t, h('div.gears', {}, o.cells), h('p.note', { text: '歯車を選んでから、移したいマスを押す。同じ種類・同じ強さを重ねると合体。となりに違う種類を置くと+10%、増幅歯車なら+40%×強さ。' }), h('div.two', {}, o.buy, o.drop));
    o.up = () => { const s = net.s, c = s.gears.cells, bo = gearBonus(c); if (o.sel !== null && !c[o.sel]) o.sel = null; set(o.t, RES.map((k) => `${RES_INFO[k].name}+${Math.round(bo[k] * 100)}%`).join(' ・ ')); c.forEach((g, i) => { const e = o.cells[i], key = g ? g.k + g.l : '-'; if (e._k !== key) { e._k = key; e.className = 'gear' + (g ? ' g-' + g.k : ''); e.replaceChildren(...(g ? [g.k === 'amp' ? h('span.amp', { text: '増幅' }) : icon(g.k), h('b', { text: '強さ' + g.l })] : [])); } cls(e, 'sel', o.sel === i); cls(e, 'can', o.sel !== null && o.sel !== i && !!g && g.k === c[o.sel].k && g.l === c[o.sel].l); }); const cost = gearCost(s), full = !c.includes(null); set(o.buy, full ? '盤がいっぱい' : `歯車を作る(知識${fmt(cost)})`); o.buy.disabled = full || s.res.know.lt(cost); o.drop.disabled = o.sel === null; }; return o.up; }),
  mech('drones', 'ドローン', (b, o) => { o.r = [0, 1, 2].map((i) => { const t = h('b'); return { t, el: h('button.row.pick', { id: 'drone-' + i, onclick: () => modal(`${i + 1}号機の仕事`, [...DRONE_JOBS.filter((j) => !j.need || net.s.un[j.need]).map((j) => h('button.big' + (net.s.drones[i] === j.id ? '.pri' : ''), { onclick: () => { act('drone', { i, job: j.id }); sfx('up'); close(); } }, j.name)), h('button.big', { onclick: () => { act('drone', { i, job: null }); close(); } }, '休ませる')]) }, h('span.mid', {}, h('b', { text: `${i + 1}号機` }), h('small', { text: '押して仕事を変える' })), h('span.cost', {}, t)) }; }); b.append(...o.r.map((x) => x.el)); return () => o.r.forEach((x, i) => set(x.t, DRONE_JOBS.find((j) => j.id === net.s.drones[i])?.name ?? '休み中')); }),
  mech('heat', '臨界運転', (b, o) => { o.t = h('p.note'); o.f = h('i'); o.seg = h('div.seg.heat', {}, HEAT.map((x, i) => h('button', { onclick: () => act('heat', { lv: i }) }, h('b', { text: '×' + x.mult }), h('small', { text: x.name })))); o.cool = h('button.big.cool', { id: 'btn-cool' }, '冷やす(連打・長押し)'); let c = 0; hold(o.cool, () => { c++; sfx('tap', 'know'); }, { now: true, first: 300, every: 110, min: 90 }); setInterval(() => { if (c) { act('cool', { n: Math.min(30, c) }); c = 0; } }, 150); b.append(o.t, h('div.temp', {}, o.f), o.seg, o.cool); return () => { const H = net.s.heat, d = (H.down - net.now()) / 1000; set(o.t, d > 0 ? `炉が止まった! 再開まで${Math.ceil(d)}秒(全生産×0.4)` : `温度 ${Math.round(H.temp)}度。100度で35秒間止まる。`); css(o.f, 'width', H.temp + '%'); cls(o.f, 'hot', H.temp > 70); [...o.seg.children].forEach((x, i) => { cls(x, 'on', i === H.lv); x.disabled = d > 0; }); }; }),
  mech('recast', '鋳直し', (b, o) => { o.t = h('p.note'); o.b = h('button.big.pri', { id: 'btn-recast', onclick: () => modal('設備をすべて溶かす?', [h('p.note', { text: '設備の数は0に戻りますが、強化と資源は残ります。複数人の時は投票になります。' }), h('button.big.pri', { onclick: () => { act('recast'); close(); } }, '溶かす'), h('button.big', { onclick: close }, 'やめる')]) }); b.append(o.t, o.b); return () => { const s = net.s, n = Object.values(s.eq).reduce((a, c) => a + c, 0), a = recastMult(s.recast.melted), c = recastMult(s.recast.melted + n); set(o.t, `設備の数に応じて、全生産の倍率が上がる。いま×${fmt(a)}。溶かすと×${fmt(c)}(今の${(c / a).toFixed(2)}倍)`); o.b.disabled = n < RECAST_MIN || !!s.dawn; set(o.b, n < RECAST_MIN ? `設備が${RECAST_MIN}個以上で溶かせる` : `設備${fmt(n)}個を溶かす`); }; }),
];
const expText = (x) => (x.kind === 'haul' ? `資源を${fmtTime(x.sec)}ぶん` : `遺物: ${x.type === 'all' ? '全生産' : x.type === 'tap' ? 'タップ' : RES_INFO[x.type].name}+${Math.round(x.pow * 100)}%`);
function buildMech() { G.mechBox = h('div.mechs'); G.mechNext = h('div.next'); G.starBox = h('div.starbox'); G.cardBox = h('div.cards'); G.panel.mech.append(h('div.phead', {}, h('h2', { text: '仕掛け' })), G.mechBox, G.mechNext, G.starBox, G.cardBox); }
function renderMech() {
  const s = net.s;
  for (const m of MECH) { if (!s.un[m.key]) { if (G.mech[m.key]) { G.mech[m.key].el.remove(); delete G.mech[m.key]; } continue; } if (!G.mech[m.key]) { const body = h('div.mb'), o = {}; const el = h('section.mech', { id: 'm-' + m.key }, h('h3', { text: m.name }), inline(m.key) || '', body); G.mech[m.key] = { el, up: m.make(body, o) }; G.mechBox.prepend(el); } G.mech[m.key].up(); }
  const i = s.sec, u = unlockOf(s, i); const nx = s.dawn ? '' : i === 7 ? '「天窓」を直すと、朝が来る。最後に「夜の主」が待っている。' : `次は「${SECTIONS[i].name}」を直すと「${u.unlockName}」が開く。${u.unlockDesc}`; set(G.mechNext, nx);
  renderStars(G.starBox, false);
  const key = s.cards.map((c) => c.id).join() + JSON.stringify(s.relic); if (G.cardBox._k !== key) { G.cardBox._k = key; const rel = Object.entries(s.relic).filter(([, v]) => v > 0); G.cardBox.replaceChildren(...(s.cards.length ? [h('h3', { text: `今夜の導き ${s.cards.length}枚` }), ...s.cards.map((c) => h('p.got', {}, h('b', { text: CARD[c.id].name }), h('small', { text: CARD[c.id].desc })))] : []), ...(rel.length ? [h('h3', { text: '遺物' }), ...rel.map(([k, v]) => h('p.got', {}, h('b', { text: RELIC_NAMES[k] }), h('small', { text: `${k === 'all' ? '全生産' : k === 'tap' ? 'タップ' : RES_INFO[k].name}+${Math.round(v * 100)}%` })))] : [])); }
}
function renderStars(box, force) {
  const s = net.s; cls(box, 'hide', !force && !s.starsAll); if (!force && !s.starsAll) return;
  if (!box._b) { box._b = true; box._t = h('p.note'); box._r = h('div.rows'); box.append(h('h3', { text: '星図(ずっと残る強化)' }), box._t, box._r); }
  set(box._t, `曙光 ${s.stars}。夜が明けても消えない強化に使える。`);
  list(box._r, STARS, (d) => d.id, (d) => { const o = {}, el = h('button.row.star', { onclick: () => { if (net.s.stars >= d.cost(net.s.star[d.id] || 0)) act('star', { id: d.id }); else sfx('no'); } }, h('span.cnt', {}, o.l = h('b')), h('span.mid', {}, h('b', { text: d.name }), h('small', { text: d.desc })), h('span.cost', {}, o.c = h('b'))); el.o = o; return el; }, (el, d) => { const l = s.star[d.id] || 0, mx = l >= d.max; set(el.o.l, l); set(el.o.c, mx ? '完成' : `曙光${d.cost(l)}`); cls(el, 'can', !mx && s.stars >= d.cost(l)); el.disabled = mx; });
}

// ---- 仲間 ----
function buildCrew() {
  G.crew = h('div.rows'); G.perk = h('div.perk', { id: 'perk' }); G.logs = h('ul.log'); G.crewT = h('h2');
  G.panel.crew.append(h('div.phead', {}, G.crewT, h('button.mini2', { onclick: invite }, '招待する')), G.perk, h('div.two', {}, h('button.big', { id: 'btn-games', onclick: games }, 'みんなで遊ぶ'), h('button.big', { id: 'btn-dex2', onclick: dex }, '星つり図鑑')), G.crew, G.book = h('button.row.book', { id: 'btn-book', onclick: book }, h('span.mid', {}, h('b', { text: '実績帳' }), h('small', { text: 'みんなで集める。1つごとに全生産+3%がずっと続く' })), h('span.cost', {}, h('b'))), h('h3', { text: 'できごと' }), G.logs);
}
function renderCrew() {
  const s = net.s, me = net.me(), ps = Object.values(s.players).sort((a, b) => b.online - a.online || a.hue - b.hue); set(G.crewT, `仲間 ${ps.length}/9人`);
  list(G.crew, ps, (p) => p.id, (p) => { const o = {}; const el = h('div.mem', {}, o.f = h('i.face'), h('div', {}, o.n = h('b'), o.d = h('small')), o.r = h('span.mr')); el.o = o; return el; }, (el, p) => { const o = el.o; css(o.f, 'background', HUES[p.hue]); set(o.n, p.name + (p.id === net.pid ? '(あなた)' : '')); set(o.d, `腕前${p.lv} ・ 釣り${p.run.fish || 0} ・ タップ${fmt(p.run.taps)}`); set(o.r, !p.online ? '留守' : p.idle ? '休憩中' : RES_INFO[p.role].roleLong); cls(el, 'off', !p.online || p.idle); });
  set(G.book.lastChild.firstChild, `${Object.keys(s.ach).length}/${ACHS.length}`);
  const pk = (me.offer || []).join() + me.perks.join() + me.lv; if (G.perk._k !== pk) { G.perk._k = pk; G.perk.replaceChildren(h('div.lv', {}, h('b', { text: `あなたの腕前 ${me.lv}` }), h('small', { text: me.perks.length ? [...new Set(me.perks)].map((x) => PERK[x].name + (me.perks.filter((y) => y === x).length > 1 ? '×' + me.perks.filter((y) => y === x).length : '')).join('、') : '腕前が4上がるごとに、得意なことを1つ選べる' }), G.xp = h('span.bar', {}, h('i'))), ...(me.offer ? [h('p.note', { text: '得意なことを1つ選ぶ(ずっと残る)' }), ...me.offer.map((id, i) => h('button.row.pick.can', { onclick: () => { act('perk', { i }); sfx('up'); } }, h('span.mid', {}, h('b', { text: PERK[id].name }), h('small', { text: PERK[id].desc }))))] : [])); }
  css(G.xp.firstChild, 'width', (me.xp / xpNeed(me.lv)) * 100 + '%');
  list(G.logs, [...s.log].reverse().slice(0, 14), (l) => l.i, (l) => h('li', { text: l.text }));
}

// ==================== 毎回の更新 ====================
const shown = {};
function jump(k, v) { // 生産が一気に増えた時、何倍になったかを見せる
  const el = G['r_' + k].el, was = el._v; el._v = v; if (!was || was.m <= 0) return; const x = v.div(was).num(); if (x < 1.25 || !Number.isFinite(x)) return;
  el.querySelector('.up2')?.remove(); const t = h('i.up2', { text: '×' + (x >= 100 ? fmt(B(x)) : x.toFixed(1)) }); el.append(t); setTimeout(() => t.remove(), 1500); bump(el);
}
function render() {
  const s = net.s, me = net.me(); if (!s || !me || !G) return;
  const m = mode(), need = s.dawn ? null : stepNeed(s, s.rt.pour); scene.need = need; snd.lit = s.dawn ? 1 : s.sec / 8;
  set(G.night, `第${s.night.n}夜 ${s.dawn ? '夜明け' : SECTIONS[s.sec].name}`);
  for (const k of RES) { cls(G['r_' + k].el, 'off', !s.un[k]); set(G['r_' + k].rate, `+${fmt(s.rt.rate[k])}/秒`); jump(k, s.rt.rate[k]); }
  // 修復
  if (need) {
    const f = s.sec === 0 && (s.step === 4 || !s.un[FIRST_STEPS[s.step].unlock]) ? (s.step === 4 ? { name: unlockOf(s, 0).unlockName } : FIRST_STEPS[s.step]) : null, tw = tailwind(s); set(G.goalT, `${SECTIONS[s.sec].name}の修復 ${s.step + 1}/${STEPS}`);
    let eta = 0, ready = true;
    for (const g of G.goalB) { const n = need[g.k]; cls(g.el, 'hide', n.isZero()); if (n.isZero()) continue; const left = n.sub(s.poured[g.k]).max(0), a = Math.min(1, s.poured[g.k].div(n).num()), b = Math.min(1, s.poured[g.k].add(s.res[g.k]).div(n).num()); css(g.f, 'width', a * 100 + '%'); css(g.g, 'width', b * 100 + '%'); set(g.t, left.isZero() ? '完了' : (m === 'mid' ? '' : 'あと') + fmt(left)); const lack = left.sub(s.res[g.k]); if (lack.m > 0) { ready = false; const r = s.rt.rate[g.k].add(s.rt.taps[g.k].mul(1.5)); eta = Math.max(eta, r.m > 0 ? lack.div(r).num() : Infinity); } }
    set(G.goalE, (ready ? '注げば直る!' : eta > 600 ? '設備を増やそう' : `約${fmtTime(eta)}`) + (tw < 0.97 ? ` ・ 追い風で必要量−${Math.round((1 - tw) * 100)}%` : f && !ready && eta <= 600 ? ` ・ 直すと「${f.name}」` : '')); cls(G.goal, 'ready', ready); G.pour.disabled = false;
  } else { set(G.goalT, '夜明け'); set(G.goalE, '次の夜をえらぼう'); G.goalB.forEach((g) => cls(g.el, 'hide', true)); G.pour.disabled = true; }
  // 手元
  const ev = s.event, now = net.now(), syn = ev?.type === 'sync' && now > ev.start; set(G.tapN, s.ignite ? '点火!' : syn ? 'せーの!' : s.beast.fight ? '追い払う' : RES_INFO[me.role].verb); css(G.tap, '--hot', (me.hot || 0) * 100 + '%'); set(G.tapA, s.ignite ? (s.ignite.hit[net.pid] ? '仲間を待っている' : 'いま押す!') : syn ? '輪が重なったら押す' : `+${fmt(tapOf(me, s.rt.taps[me.role]))} ${RES_INFO[me.role].name}`); for (const k of RES) { cls(G.tap, k, me.role === k); cls(G.role, k, me.role === k); }
  if (G.roleI._k !== me.role) { G.roleI._k = me.role; G.roleI.replaceChildren(icon(me.role)); } set(G.roleN, RES_INFO[me.role].role);
  if (m === 'phone' ? tab === 'eq' : m === 'wide' || tab === 'eq') renderEq();
  if (tab === 'up') renderUp(); if (tab === 'mech') renderMech(); if (tab === 'crew' || innerWidth >= 1600) renderCrew();
  badges(); renderVote(); renderEvent(); { const [t, to] = [hint()].flat(); set(G.hint, t); G.hint._to = to; cls(G.hint, 'go', !!to && !(mode() === 'wide' && to === 'eq')); } quests(); { const busy = !!(s.event || s.ignite), on = G.talk.render() && !busy; cls($('#stage'), 'talkon', on); scene.top = on && G.hint.offsetHeight ? 40 : 0; G.rod.render(); inviteCard(); } guideCard(); clock();
}
function badges() {
  const s = net.s, me = net.me(), b = (k, t) => { const e = G.nav[k].lastChild; set(e, t === '●' ? '' : t || ''); cls(e, 'dot', t === '●'); cls(e, 'on', !!t); };
  b('eq', EQUIP.some((e) => eqVisible(s, e) === 'open' && s.res[e.res].gte(eqCost(e.id, s.eq[e.id] || 0, 1, s.rt.cost))) ? '●' : ''); const u = visibleUpgrades(s).filter((x) => s.res[x.res].gte(x.cost)).length; b('up', u || '');
  const fresh = MECH.some((m) => s.un[m.key] && !seenKeys[m.key]); if (tab === 'mech' && fresh) { for (const m of MECH) if (s.un[m.key]) seenKeys[m.key] = 1; store.set('yoake.seen', seenKeys); }
  b('mech', fresh ? '新' : (s.un.exp && s.exp.active.length < (s.sec >= 5 ? 2 : 1)) || (s.un.power && POWER_KEYS.reduce((a, k) => a + s.power[k], 0) < powerMax(s)) || (s.un.beast && !s.beast.fight && s.beast.readyAt < net.now()) || (s.un.drones && s.drones.includes(null)) ? '●' : ''); b('crew', me.offer ? '選' : ''); b('stage', me.fish?.bite || s.vote || s.invite ? '●' : '');
}
// 上の札: イベントの誘いと、投票。押さなくても進む
function inviteCard() {
  const s = net.s, v = s.vote, iv = s.invite, e = G.inv, on = !s.event && !s.ignite && !s.beast.fight && ((v && voteMin) || iv); cls(e, 'on', !!on); cls(G.topBox, 'inv1', !!on); if (!on) return; const now = net.now(), [a, b, c] = v && voteMin ? [v.title, v.votes[net.pid] !== undefined ? '投票ずみ。仲間を待っている' : v.expire ? `あと${fmtTime(Math.max(0, (v.expire - now) / 1000))}` : 'いつでもどうぞ', '見る'] : [`${GUIDES[iv.type][0]}が近づいている`, `あと${fmtTime(Math.max(0, (iv.end - now) / 1000))}。押さなくても大丈夫`, '遊ぶ'];
  e._f = v && voteMin ? () => { voteMin = false; renderVote(); render(); } : () => act('play'); set(e.children[0].children[0], a); set(e.children[0].children[1], b); set(e.children[1], c);
}
function quests() { const s = net.s; list(G.quest, s.quests || [], (q) => q.kind + q.arg + q.goal, () => { const e = h('div.quest', {}, h('b'), h('small'), h('span.bar', {}, h('i'))); return e; }, (e, q) => { set(e.children[0], QUESTS[q.kind](q)); set(e.children[1], `${Math.floor(q.have)}/${q.goal}`); css(e.children[2].firstChild, 'width', (q.have / q.goal) * 100 + '%'); }); }
function hint() { // 次にすることを、いつでも1つ示す
  const s = net.s, me = net.me(), r = s.res, own = (k) => s.eq[k] || 0; if (s.dawn) return '朝が来た。曙光を使って、次の夜をえらぼう。'; if (s.ignite) return '「点火!」を押そう。'; if (s.beast.fight) return BEAST[beastForm(s.beast.fight)].desc;
  if (s.night.n === 1 && s.sec === 0) {
    if (!own('o1') && r.ore.lt(10)) return me.run.spot ? `その調子! 光る所を続けてねらおう(鉱石${fmt(r.ore)}/10)` : `太陽の「光る所」をねらって押そう。1回で10回ぶん!(鉱石${fmt(r.ore)}/10)`; if (!own('o1')) return ['「設備」で「つるはし台」を買おう。自動で鉱石が増える。', 'eq'];
    if (!s.upg.t1 && r.ore.gte(15)) return ['「強化」で「丈夫な手袋」を買おう。タップが2倍になる。', 'up']; if (s.step === 0 && own('o1') < 10) return ['つるはし台を増やそう。10個になると生産が2倍になる。', 'eq']; if (s.step === 0) return '下の「注ぐ」を長押しして、装置に鉱石を流しこもう。';
    if (s.step === 1 && !own('p1')) return ['「設備」に「作業台」が増えた。部品も作ろう。', 'eq']; if (s.un.skill && !me.run.skill) return `左下の特技「${RES_INFO[me.role].skill}」を使ってみよう。助手が続いて連携になる。`; if (s.un.know && !own('k1')) return ['「観察ノート」を買って、知識を集めはじめよう。', 'eq']; if (visibleUpgrades(s).some((u) => r[u.res].gte(u.cost))) return ['買える強化がある。どれも効き目はずっと続く。', 'up']; if (s.step === 1 && own('p1') < 10 && r.ore.gte(eqCost('p1', own('p1'), 1, s.rt.cost))) return ['作業台を10個まで増やそう。部品の生産が2倍になる。', 'eq']; if (s.step === 1 && !own('o2') && r.parts.gte(200)) return ['部品200で「掘削ドリル」が買える。鉱石が一気に増える。', 'eq'];
  }
  if (s.un.skill && s.chain.roles.length && now6()) return '連携のチャンス! 特技を続けよう。'; if (me.offer) return ['腕前が上がった。得意なことを1つ選ぼう。', 'crew']; if (s.un.exp && !s.exp.active.length) return ['遠征隊が待っている。「仕掛け」から送り出そう。', 'mech']; if (s.un.power && POWER_KEYS.reduce((a, k) => a + s.power[k], 0) < powerMax(s)) return ['電力が余っている。「仕掛け」の配電盤で割り当てよう。', 'mech']; if (s.un.drones && s.drones.every((x) => !x)) return ['ドローンが仕事を待っている。何を任せる?', 'mech']; if (s.un.beast && s.beast.readyAt < net.now() && !s.event) return ['獣の気配がする。みんなで挑もう。', 'mech'];
  if (s.sky && s.sky.end > net.now()) { const k = SKY[s.sky.id]; return [`いまは「${k.name}」 ${k.desc}。${k.tip}!`, k.cost || (k.line && me.role === k.line) ? 'eq' : null]; }
  if (s.helper && now9() % 2) return 'のんびりどうぞ。助手がゆっくり進めています'; if (me.run.fish < 3 && me.fish) return me.fish.bite ? 'かかった! 「引き上げる」を押そう' : '星つりの糸をたらしている。かかるまで、おしゃべりしよう';
  const nx = unlockOf(s, s.sec); return `目標: ${SECTIONS[s.sec].name}を直す(あと${STEPS - s.step}段階)${nx.unlock === 'dawn' ? '。最後に夜の主が待つ' : `と「${nx.unlockName}」が開く`}`;
}
const now9 = () => Math.floor(net.now() / 9000);
const now6 = () => net.now() - net.s.chain.last < 12000 && !net.s.chain.roles.includes(net.me().role) && net.now() >= net.me().skillAt;
function clock() { // 0.1秒ごと: 資源のなめらかな表示と残り時間
  const s = net.s, me = net.me(); if (!s || !me || !G) return; const now = net.now(), dt = Math.min(1.2, (performance.now() - net.got) / 1000);
  for (const k of RES) { const aim = s.res[k].add(net.online ? s.rt.rate[k].mul(dt) : 0); let v = shown[k] ?? aim; v = v.add(aim.sub(v).mul(0.45)); if (v.m < 0 || aim.lt(v.mul(0.3))) v = aim; shown[k] = v; set(G['r_' + k].amt, fmt(v)); }
  const w = (me.skillAt - now) / 1000; set(G.skN, RES_INFO[me.role].skill); set(G.skT, !s.un.skill ? 'まだ使えない' : w > 0 ? `${Math.ceil(w)}秒` : '使える!'); cls(G.skill, 'rdy', s.un.skill && w <= 0); css(G.skill, '--cd', s.un.skill ? Math.max(0, Math.min(1, w / skillCd(s, me))) * 100 + '%' : '100%');
  const chips = s.buffs.filter((b) => b.until > now && b.id !== 'fever').slice(-3);
  list(G.buffs, chips, (b) => b.id, (b) => h('span.bf'), (e, b) => set(e, `${b.name} ${b.all ? '全生産×' + b.all : b.line ? RES_INFO[b.line].name + '×' + b.mul : b.crit ? '会心+' + Math.round(b.crit * 100) + '%' : b.tap ? 'タップ×' + b.tap : `設備${Math.round((1 - b.cost) * 100)}%引き`} ${Math.ceil((b.until - now) / 1000)}秒`));
  const cl = 12 + 5 * s.cards.filter((x) => x.id === 'chain').length - (now - s.chain.last) / 1000, on = s.chain.roles.length && cl > 0; cls(G.chain, 'on', on); if (on) set(G.chain, `連携 ${s.chain.roles.map((r) => RES_INFO[r].role).join('→')} 次は${RES.filter((r) => s.un[r] && !s.chain.roles.includes(r)).map((r) => RES_INFO[r].role).join('か')} ${Math.ceil(cl)}秒`);
  const fb = s.buffs.find((b) => b.id === 'fever' && b.until > now), fl = fb ? (fb.until - now) / 15000 : s.fever || 0; css(G.fvI, 'width', Math.min(1, fl) * 100 + '%'); set(G.fvT, fb ? `フィーバー! タップ×${fb.tap} 全生産×${fb.all}` : fl > 0.8 ? 'もうすぐフィーバー!' : 'フィーバー'); cls(G.fv, 'hot', !fb && fl > 0.8); cls(document.body, 'fever', !!fb); snd.fever = !!fb; if (fb && document.visibilityState === 'visible' && Math.random() < 0.55) rain(RES.filter((k) => s.un[k])[Math.floor(Math.random() * RES.filter((k) => s.un[k]).length)]);
  const cb = s.chest && s.chest.end > now && G.chest._o !== s.chest.id; cls(G.chest, 'on', cb); cls(G.chest, 'late', false); if (cb && G.chest._c !== s.chest.id) { G.chest._c = s.chest.id; css(G.chest, '--x', String(0.08 + ((s.chest.id * 0.37) % 0.84))); }
  if (s.event || s.beast.fight || s.ignite) tickEvent(now); title2(now); cls(G.fv, 'hide', !s.un.parts); if (s.vote) tickVote(now);
}
// ほかの作業をしている時は、ブラウザのタブの名前で知らせる
function title2() { const me = net.me(), n = G.talk.T.unread, t = document.visibilityState === 'visible' ? '' : me.fish?.bite ? '★かかった! ' : n ? `(${n}) ` : ''; if (document.title !== t + 'よあけ機関') document.title = t + 'よあけ機関'; }
addEventListener('visibilitychange', () => { if (G && document.visibilityState === 'visible') { G.talk.T.unread = 0; title2(); } });
setInterval(clock, 100);

// ---- 投票 ----
let voteSeen = 0, voteMin = false;
function voteOpt(kind, id) { if (kind === 'card' || kind === 'keep') return CARD[id]; if (kind === 'box') return BOXES.find((t) => t.id === id); if (kind === 'trade') return TRADES.find((t) => t.id === id); if (kind === 'night') return { name: NIGHT[id].name, desc: `${NIGHT[id].desc}${NIGHT[id].star > 1 ? `(曙光×${NIGHT[id].star})` : ''}` }; if (kind === 'exp') return { go: { name: '進む', desc: '持ち帰る量×1.7。成功の確率は下がる(今の4分の3)' }, back: { name: 'すぐ帰る', desc: 'いますぐ、必ず7割を持ち帰る' } }[id]; return { yes: { name: '溶かす', desc: `倍率×${fmt(recastMult(net.s.recast.melted))} → ×${fmt(recastMult(net.s.recast.melted + Object.values(net.s.eq).reduce((a, b) => a + b, 0)))}` }, no: { name: 'まだ溶かさない', desc: 'もう少し設備を増やしてから' } }[id]; }
function renderVote() {
  const s = net.s, v = s.vote, box = G.sheet; cls(box, 'on', !!v); if (!v) { box._id = null; box.replaceChildren(); return; }
  if (voteSeen !== v.id) { voteSeen = v.id; voteMin = !['night', 'keep'].includes(v.kind); }
  const key = v.id + (voteMin ? 'm' : ''); cls(box, 'min', voteMin);
  if (box._id !== key) {
    box._id = key; box._o = []; box._t = h('small');
    if (voteMin) { box.replaceChildren(); return; }
    box._o = v.opts.map((id, i) => { const o = voteOpt(v.kind, id), who = h('span.who'); return { who, el: h('button.opt', { 'data-i': i, onclick: () => { act('vote', { id: v.id, i }); sfx('buy', 6); } }, h('b', { text: o.name }), h('small', { text: o.desc }), o.tip && h('small.tip', { text: 'コツ: ' + o.tip }), who) }; });
    box.replaceChildren(h('div.sh', {}, h('div', {}, h('h3', { text: v.title }), box._t), h('button.mini', { 'aria-label': 'あとで選ぶ', onclick: () => { voteMin = true; renderVote(); render(); } }, 'あとで')), inline(v.kind) || '', h('div.opts', {}, box._o.map((x) => x.el)), v.kind === 'night' ? dawnBox() : v.kind === 'keep' ? h('p.note', { text: '選んだ導きは、次の夜の最初から効く。' }) : '');
  }
  if (voteMin) return;
  box._o.forEach((x, i) => { cls(x.el, 'on', v.votes[net.pid] === i); const ids = Object.keys(v.votes).filter((p) => v.votes[p] === i); set(x.who, ids.map(nm).join('、')); }); tickVote(net.now()); if (v.kind === 'night') renderStars(box._star, true);
}
function tickVote(now) { const v = net.s.vote, t = G.sheet._t; if (!t) return; const solo = net.s.rt.humans <= 1; set(t, Object.keys(v.votes).length ? `あと${Math.max(0, Math.ceil((v.end - now) / 1000))}秒で決まる` : v.expire ? `あと${Math.max(0, Math.ceil((v.expire - now) / 1000))}秒${v.kind === 'trade' ? 'で去ってしまう' : 'で締め切り'}` : solo ? '好きな物を選ぼう' : 'みんなで1つ選ぶ。多数決'); }
function dawnBox() { const d = net.s.dawn, b = h('div.dawn', {}, h('p.dt', { text: `第${d.night}夜を ${fmtTime(d.time)} で越えた。曙光を${d.got}手に入れた。` }), h('p.note', { text: `みんなのタップ ${fmt(d.taps)}回 ・ 追い払った獣 ${d.beasts}体 ・ 星のかけら ${d.shards}${d.lord ? ' ・ 夜の主に勝利(曙光×1.3)' : ''}` }), h('div.titles', {}, Object.entries(d.titles).map(([id, t]) => h('span', {}, h('b', { text: t }), nm(id)))), G.sheet._star = h('div.starbox')); return b; }

// ---- イベント ----
let mets = [];
const evKey = (s) => (s.ignite ? 'g' + s.sec : s.event ? 'e' + s.event.id : s.beast.fight ? 'b' + s.beast.fight.id : '');
function renderEvent() {
  const s = net.s, e = s.event, f = s.beast.fight, g = s.ignite, key = evKey(s), box = G.ev; const away = mode() === 'phone' && tab !== 'stage'; cls(G.evgo, 'on', !!key && away); if (key) set(G.evgo, `${g ? '全員で点火' : e ? (EV[e.type]?.name || { meteor: '流星群', sync: 'せーの!', fuse: '停電' }[e.type]) : BEAST[f.id].name}! ここを押して参加`);
  if (box._k !== key) {
    box._k = key; mets.forEach((m) => m.remove()); mets = []; box.replaceChildren(); cls(box, 'on', !!key); box.dataset.t = g ? 'ignite' : e?.type || (f ? 'beast' : ''); G.eb = h('i'); G.et = h('b'); G.es = h('small'); if (!key) return; const hud = h('div.ehud', {}, G.et, G.es, h('span.bar', {}, G.eb)); box.append(hud); if (g) { G.lamps = h('div.lamps'); box.append(G.lamps); return tickEvent(net.now()); }
    if (f && !e && f.heads) { G.heads = Object.fromEntries(RES.map((k) => [k, h('i')])); hud.append(h('div.heads', {}, RES.map((k) => h('span.bar.' + k, {}, G.heads[k])))); }
    if (!g && e?.type === 'fuse') { G.fu = Object.fromEntries(RES.map((k) => { const i = h('i'); const b = h('button.fuse.' + k, { 'data-r': k }, h('span.fb', {}, i), icon(k), h('b', { text: { ore: '主電源', parts: '接点', know: '回路図' }[k] })); let c = 0; hold(b, () => { c++; sfx('hit'); }, { now: true, first: 300, every: 120, min: 100 }); b._iv = setInterval(() => { if (!b.isConnected) { clearInterval(b._iv); return; } if (c) { act('hit', { r: k, n: Math.min(10, c) }); c = 0; } }, 130); return [k, { b, i }]; })); box.append(h('div.fuses', {}, RES.map((k) => G.fu[k].b))); }
    if (EV[e?.type]) { G.evo = {}; box.append(EV[e.type].build(G.evo, e)); }
    if (e?.type === 'sync') { G.ring = h('i.ring'); G.dots = e.beats.map(() => h('i')); box.append(h('div.sync', {}, h('i.core'), G.ring), h('div.dots', {}, G.dots)); G.myb = {}; }
  }
  if (!key) return;
  if (e?.type === 'sync') css($('.sync', box), 'top', Math.round(scene.geo.y) + 'px');
  if (g) return;
  if (f && !e) { set(G.et, f.id === 'lord' ? `夜の主 ${{ shade: '影', rock: '岩', wind: '風' }[beastForm(f)]}の姿` : `${BEAST[f.id].name} 強さ${s.beast.lv + 1}`); if (f.heads && G.heads) for (const k of RES) css(G.heads[k], 'width', (f.heads[k] / (f.max / 3)) * 100 + '%'); css(G.eb, 'width', Math.max(0, (f.hp / f.max) * 100) + '%'); box.dataset.w = f.weak; }
}
function tickEvent(now) {
  const s = net.s, e = s.event, f = s.beast.fight; if (!G.et || G.ev._k !== evKey(s)) return; // 表示がまだ組み上がっていない
  if (s.ignite) { const g = s.ignite; if (!G.lamps) return; set(G.et, `${SECTIONS[s.sec].name}に点火しよう!`); set(G.es, `全員が押すと、全生産×3が40秒続く ・ あと${Math.max(0, Math.ceil((g.end - now) / 1000))}秒`); css(G.eb, 'width', Math.max(0, (g.end - now) / 12000) * 100 + '%'); list(G.lamps, Object.values(s.players).filter((p) => p.online && !p.idle), (p) => p.id, (p) => h('i.lamp', { style: `--h:${HUES[p.hue]}`, title: p.name }), (el, p) => cls(el, 'lit', !!g.hit[p.id])); return; }
  if (f && !e) { set(G.es, `${f.heads ? '役割ごとの首をねらおう' : beastForm(f) === 'rock' ? '特技が5倍効く' : `弱点: ${RES_INFO[f.weak].roleLong}`} ・ あと${Math.max(0, Math.ceil((f.end - now) / 1000))}秒`); return; }
  if (!e) return; const pre = now < e.start, left = Math.max(0, Math.ceil(((pre ? e.start : e.end) - now) / 1000));
  const E = EV[e.type]; if (E) { const t = now - e.start, [a, b, c] = E.text(e, pre, left, t); set(G.et, a); set(G.es, b); css(G.eb, 'width', Math.min(100, Math.max(0, c * 100)) + '%'); cls(G.ev, 'pre', pre); if (!pre) E.tick(G.evo, e, t); return; }
  if (e.type === 'meteor') { set(G.et, pre ? `流星群が来る! ${left}秒前` : `流星群 ${Math.floor(e.got)}/${e.goal}`); set(G.es, pre ? '降ってくる星をタップしよう' : `星をタップ! あと${left}秒`); css(G.eb, 'width', Math.min(100, (e.got / e.goal) * 100) + '%'); if (!pre && now < e.end && mets.length < 6 && Math.random() < 0.34) meteor(); }
  if (e.type === 'fuse') { set(G.et, pre ? `停電だ! ${left}秒後に作業開始` : '停電! 3か所を直そう'); set(G.es, `自分の役割と同じ場所は2倍速い${pre ? '' : ` ・ あと${left}秒`}`); const sum = RES.reduce((a, k) => a + e.f[k] / e.goal, 0) / 3; css(G.eb, 'width', sum * 100 + '%'); for (const k of RES) { css(G.fu[k].i, 'height', Math.min(100, (e.f[k] / e.goal) * 100) + '%'); cls(G.fu[k].b, 'ok', e.f[k] >= e.goal); cls(G.fu[k].b, 'mine', net.me().role === k); G.fu[k].b.disabled = pre; } }
  if (e.type === 'sync') { set(G.et, pre ? `せーの! ${left}秒前` : 'せーの!'); set(G.es, '輪が真ん中に重なる瞬間に、全員で「せーの!」を押す'); const i = e.beats.findIndex((b) => b > now - 250), b = e.beats[i]; if (b !== undefined && !G.rf) syncFrame(); G.dots.forEach((d, j) => { cls(d, 'now', j === i); }); css(G.eb, 'width', Math.min(100, Math.max(0, (now - e.start) / (e.end - e.start)) * 100) + '%'); }
}
function syncFrame() { const e = net.s?.event; if (!e || e.type !== 'sync' || !G || G.ev._k !== evKey(net.s)) { if (G) G.rf = 0; return; } const now = net.now(), i = e.beats.findIndex((b) => b > now - 120), b = e.beats[i]; if (b !== undefined) { const k = Math.max(0, Math.min(1, (b - now) / 1800)); G.ring.style.transform = `scale(${(1 + k * 2.4).toFixed(3)})`; G.ring.style.opacity = k >= 1 ? 0 : 1; for (const [n, d] of [[3, 1200], [2, 600], [1, 0]]) { const id = i + '-' + n; if (b - now <= d && b - now > d - 200 && !G.myb[id]) { G.myb[id] = 1; sfx('beat', n === 1); } } } G.rf = requestAnimationFrame(syncFrame); }
function sync() { act('hit', { lag: Math.round(Math.min(200, Math.max(0, net.rtt / 2))) }); scene.pulse = 1; }
function meteor() { const x = 8 + Math.random() * 72, m = h('button.met', { 'aria-label': '流れ星', style: `left:${x}%;--dx:${Math.round((Math.random() - 0.5) * 120)}px;animation-duration:${(2.4 + Math.random() * 1.4).toFixed(2)}s` }); const kill = () => { m.remove(); mets = mets.filter((k) => k !== m); }; m.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); if (m._d) return; m._d = 1; act('hit', { n: 1 }); sfx('hit'); const r = m.getBoundingClientRect(), c = scene.cv.getBoundingClientRect(); scene.burst(14, '#ffe39a', r.left - c.left + 32, r.top - c.top + 32); kill(); }); m.addEventListener('animationend', kill); mets.push(m); G.ev.append(m); }

// ---- 演出 ----
function cer(small, big, desc, to, stars = []) { const old = $('.cer'); if (old) old.remove(); const e = h('div.cer', { role: 'status' }, h('div.ci', {}, h('small', { text: small }), h('b', { text: big }), desc && h('p', { text: desc }), stars.length > 0 && h('div.stars', {}, stars.map((t) => h('span', { text: t }))), to && h('button.big.pri', { onclick: () => { e.remove(); go(to); } }, '見に行く'))); e.addEventListener('click', () => e.remove()); $('#game').append(e); setTimeout(() => e.classList.add('out'), 5200); setTimeout(() => e.remove(), 5700); }
const FX = {
  bite: (f) => { if (f.who === net.pid) { sfx('alert'); buzz(f.big ? [30, 40, 30] : 15); } else if (f.big) { scene.bubble(f.who, '大物だ! 手伝って'); sfx('alert'); } },
  catch: (f) => { const x = FISHES[f.id], mine = f.who === net.pid; if (mine) { catchCard(x, f); sfx(x.rank >= 2 ? 'prize' : f.first ? 'win' : 'mile', x.rank); buzz(x.rank >= 2 ? [30, 40, 80] : 15); const at = mid($('#cv')); if (at) for (const k of RES) if (net.s.un[k]) coins(at, k, 4 + x.rank * 3); if (x.rank >= 2) { confetti(40 + x.rank * 30); scene.flash = 0.5; } } else scene.bubble(f.who, x.name + '!'); if (x.rank >= 1 || f.first) G.talk.sys(`${f.hand ? '' : '(助手) '}${nm(f.who)}が「${x.name}」${f.cm}cmを釣った${f.help ? `(手伝い${f.help}人)` : ''}`); },
  helped: (f) => { if (f.to === net.pid) scene.bubble(f.who, '手伝うよ!'); }, say: (f) => { { const n = $('.talkon') ? 6 : 16, a = [...f.text]; scene.bubble(f.who, a.slice(0, n).join('') + (a.length > n ? '…' : ''), 4); } G.talk.said(f); if (f.who !== net.pid) { sfx('stamp'); if (mode() === 'phone' && tab !== 'stage') toast(`${nm(f.who)}「${f.text}」`); } },
  talk: () => {}, talkDone: (f) => { sfx('win'); G.talk.sys(f.same ? '全員おなじ意見! 資源60秒ぶん' : '全員が答えた。資源60秒ぶん'); if (f.same) confetti(60); }, invite: () => sfx('up'), robotEvent: (f) => { if (f.type) toast(`${GUIDES[f.type][0]}は助手が片付けた`); },
  spot: (f) => { const p = scene.spL || [0, 0], g = scene.geo; scene.float((f.gold ? '金色! +' : '+') + fmt(f.amt), f.gold ? '#ffd75a' : '#fff3cf', true, g.x + p[0] * g.R, g.y + p[1] * g.R - 26); if (f.n >= 5 && f.n % 5 === 0) banner(`急所${f.n}連続!`, `量×${(1 + 0.1 * Math.min(10, f.n - 1)).toFixed(1)}`, { ms: 800 }); },
  sky: (f) => { const k = SKY[f.id]; sfx('up'); scene.flash = 0.4; banner(k.name, k.desc, { lv: 2, ms: 1700 }); },
  ach: (f) => { const a = ACHS.find((x) => x.id === f.id); if (!a) return; sfx('win'); buzz([20, 30, 40]); confetti(60); toast(`実績「${a.name}」 全生産+${Math.round(ACH_BONUS * 100)}%がずっと続く`); },
  codeOk: (f) => { if (f.who === net.pid) { sfx('win'); buzz(20); scene.float('正解!', '#ffe39a', true); } else scene.bubble(f.who, '正解!'); }, codeNg: (f) => { if (f.who === net.pid) { sfx('no'); buzz([30, 30]); } },
  valve: (f) => { sfx('hit'); if (f.who !== net.pid) scene.bubble(f.who, `${f.x}で止めた`); }, pop: (f) => { if (f.burst) { sfx('over'); scene.shake = 1; buzz([60, 30, 60]); } else sfx('win'); },
  chest: () => sfx('alert'), chestOpen: (f) => { const c = CHESTS[f.tier], g = RES.filter((k) => f.got[k]), t = g.map((k) => `${RES_INFO[k].name}+${fmt(f.got[k])}`).join(' '); reveal(f.tier, c.name, c.win, (f.who === net.pid ? '' : (f.who ? nm(f.who) : '助手') + 'が開けた ') + t, (at) => { sfx('prize', f.tier); buzz(f.tier > 1 ? [40, 40, 90] : 25); if (at) for (const k of g) coins(at, k, [6, 10, 18, 26][f.tier]); if (f.tier >= 1) sparks(at, '#ffe39a', 14 + f.tier * 12, 1.5); if (f.tier >= 2) { confetti(f.tier === 3 ? 150 : 80); if (scene) { scene.flash = 0.6; scene.shake = 0.5; } } }); },
  fever: () => { sfx('fever'); buzz([30, 30, 80]); scene.flash = 0.6; scene.burst(80, '#ffe39a', null, null, 1.6); confetti(60); setTimeout(() => banner('フィーバー!', 'タップ×3 全生産×1.5', { lv: 3, kind: 'fvb', ms: 1700 }), $('.cbox') ? 1800 : 0); },
  quest: (f) => { sfx('win'); buzz(25); scene.burst(30, '#ffe39a'); { const at = mid(G.quest) || [innerWidth / 2, 150]; for (const k of RES) if (net.s.un[k]) coins(at, k, 7); } toast(`お題達成「${QUESTS[f.q.kind](f.q)}」 資源45秒ぶん${f.shard ? '+星のかけら' : ''}`); }, hot: (f) => { if (f.who === net.pid) { sfx('mile'); banner('熱気最大!', 'タップ×2.5', { ms: 1000 }); } else scene.bubble(f.who, '熱気最大!'); },
  crit: (f) => { if (f.big) { sfx('bigcrit'); buzz([20, 20, 60]); scene.shake = 0.6; scene.flash = 0.35; scene.burst(50, '#ff9be8', null, null, 1.6); banner('超会心! ×50', '+' + fmt(f.amt), { lv: 2, kind: 'hyper' }); return; } sfx('crit'); buzz(12); scene.shake = Math.max(scene.shake, 0.18); scene.burst(10, '#fff3a8'); scene.float('会心! +' + fmt(f.amt), '#fff3a8', true); }, level: (f) => toast(`腕前が${f.lv}に上がった(タップ+5%)`),
  welcome: (f) => { if (f.nights > 0) { toast(`留守の間に${f.nights}回、夜が明けた`); } modal('おかえりなさい', [h('p.note', { text: `${fmtTime(f.sec)}のあいだに、部屋で増えた資源です。` }), h('div.gain', {}, RES.filter((k) => net.s.un[k]).map((k) => h('div', {}, icon(k), h('b', { text: '+' + fmt(f.got[k]) })))), f.steps > 0 && h('p.note', { text: `修復も${f.steps}段階進みました。` }), h('button.big.pri', { onclick: close }, '続ける')]); },
  buyEq: (f) => { const mine = f.who === net.pid, row = $('#eq-' + f.id), at = mid(row?.querySelector('.art')); if (mine) { const n = performance.now(); buyN = n - buyAt < 900 ? buyN + 1 : 0; buyAt = n; sfx('buy', buyN); if (at) { sparks(at, RC[EQ[f.id].line], 7 + Math.min(10, buyN)); bump(row.querySelector('.pic')); } } const a = milestoneCount(f.from), b = milestoneCount(f.from + f.n); if (b > a) { sfx('mile'); buzz(35); banner(`生産×${Math.pow(2, b - a)}!`, `${EQ[f.id].name} ${f.from + f.n}個`, { kind: EQ[f.id].line }); if (at) sparks(at, '#fff3cf', 30, 1.7); scene.burst(24, RC[EQ[f.id].line]); const el = $('#eq-' + f.id); if (el) { el.classList.remove('mile'); void el.offsetWidth; el.classList.add('mile'); } } },
  buyUp: (f) => { if (!f.who) return; /* 助手やドローンの買い物は、いちいち知らせない */ sfx('up'); if (f.who === net.pid) { buzz(20); sparks(upAt || mid(G.nav.up), '#ffe39a', 22, 1.4); } toast(`${f.who === net.pid ? '' : nm(f.who) + 'が'}「${UP[f.id].name}」を手に入れた`); }, skill: (f) => { sfx('skill', f.n); scene.float('+' + fmt(f.amt), RC[f.role], true); scene.burst(18, RC[f.role]); if (f.who !== net.pid) toast(`${f.who ? nm(f.who) : '助手ロボ'}の「${RES_INFO[f.role].skill}」${f.n > 1 ? ` ${f.n}連携!` : ''}`); if (f.who) scene.bubble(f.who, RES_INFO[f.role].skill + '!'); }, triple: (f) => { sfx('triple'); scene.flash = 0.8; scene.burst(60, '#ffe39a'); banner('三重連携!', `全生産×${f.mul}`, { lv: 2 }); buzz([20, 30, 50]); confetti(50); },
  ignite: () => { sfx('alert'); if (mode() === 'phone' && tab !== 'stage') go('stage'); }, ignited: (f) => { sfx('triple'); scene.shake = 0.7; if (f.all) scene.float('全員点火! 全生産×3', '#ffe39a', true); },
  step: () => { sfx('step'); scene.flash = 0.7; scene.burst(40, '#ffc65c'); scene.shake = 0.35; buzz(40); confetti(40); banner('修復!', '全生産×1.1', { lv: 2 }); }, unlock: (f) => cer('装置がひとつ動きだした', `「${f.name}」が開いた`, f.desc, f.key === 'parts' || f.key === 'know' ? 'eq' : null), section: (f) => { sfx('section'); scene.flash = 1.2; scene.burst(110, '#ffd879', null, null, 1.5); confetti(140); if (f.key !== 'dawn') cer(`${SECTIONS[f.sec].name}が直った。空が少し明るくなった`, `新しい仕掛け「${f.name}」`, f.desc, 'mech', (f.stars || []).map((x) => `${x.t}いちばん: ${nm(x.who)}`)); },
  vote: () => sfx('alert'), voteEnd: (f) => { if (f.opt && f.kind !== 'night') toast(`「${voteOpt(f.kind, f.opt).name}」に決まった`); else if (!f.opt && f.kind === 'trade') toast('行商人は去っていった'); }, expGo: (f) => { sfx('up'); toast(`遠征隊が${f.dest}へ出発した`); }, expEnd: (f) => { sfx(f.win ? 'win' : 'lose'); toast(f.x.kind === 'relic' ? (f.win ? `遺物「${RELIC_NAMES[f.x.type]}」を持ち帰った!` : '遺物のかけらだけ持ち帰った(+5%)') : f.win ? `遠征は大成功。資源${fmtTime(f.x.sec)}ぶん!` : '遠征隊は途中で引き返した'); },
  event: (f) => { sfx(f.type === 'fuse' ? 'over' : 'alert'); }, eventEnd: (f) => { if (f.missed) return; sfx(f.win ? 'win' : 'lose'); if (f.win) { scene.flash = 0.8; scene.burst(80, '#ffe39a'); confetti(90); buzz([30, 30, 60]); banner('大成功!', '全生産×2', { lv: 2 }); } else scene.float(`達成度${Math.round(f.c * 100)}%`, '#fff3a8', true); }, beat: (f) => { if (f.who === net.pid) { sfx('hit'); scene.float(f.sc >= 1 ? 'ぴったり!' : f.sc >= 0.7 ? 'いい感じ' : f.sc > 0 ? '惜しい' : 'ずれた', f.sc >= 0.7 ? '#ffe39a' : '#c9cfff', true); } else scene.bubble(f.who, f.sc >= 1 ? 'ぴったり!' : 'せーの!'); },
  beast: (f) => { sfx('beast'); scene.shake = 1; if (f.id === 'lord') { if (mode() === 'phone' && tab !== 'stage') go('stage'); scene.float('夜の主が現れた!', '#ff9db0', true); } }, beastEnd: (f) => { sfx(f.win ? 'win' : 'lose'); if (f.win) { scene.flash = 1; scene.shake = 0.6; scene.burst(90, '#b9a7ff'); banner('追い払った!', '', { lv: 2 }); confetti(110); toast(`${BEAST[f.id].name}: ${BEAST[f.id].prize}`); } else if (f.id === 'lord') scene.float('朝日が、主を溶かしていく', '#c9cfff', true); else scene.float(`逃げられた(残り${Math.ceil(f.left * 100)}%)`, '#c9cfff', true); }, overheat: () => { sfx('over'); scene.shake = 1; toast('炉が熱くなりすぎて止まった!', 'bad'); }, recast: (f) => { sfx('recast'); scene.flash = 1.3; scene.shake = 0.8; scene.burst(120, '#ff9d57', null, null, 1.6); scene.float(`鋳直し! ×${fmt(f.to)}`, '#ffd98a', true); },
  dawn: () => { sfx('dawn'); confetti(200); scene.flash = 2; scene.burst(160, '#ffe39a', null, null, 1.8); cer('8つの区画がすべて動きだした', '夜が明けた!', '町に朝の光がとどいた。'); }, night: (f) => { cer(`第${f.n}夜`, NIGHT[f.type].name, NIGHT[f.type].desc + '。仕掛けの開く順番も変わった。'); sfx('section'); }, star: () => sfx('mile'), gear: () => sfx('buy', 8), merge: () => sfx('mile'), stamp: (f) => { sfx('stamp'); scene.bubble(f.who, STAMPS[f.i]); if (f.who !== net.pid && (mode() === 'phone' && tab !== 'stage')) toast(`${nm(f.who)}「${STAMPS[f.i]}」`); }, toast: (f) => toast(f.text),
};

// ---- 小窓 ----
function close() { $('.modal')?.remove(); }
function modal(t, kids) { close(); const m = h('div.modal', { onclick: (e) => { if (e.target === m) close(); } }, h('div.mbox', { role: 'dialog', 'aria-label': t }, h('div.sh', {}, h('h2', { text: t }), h('button.mini', { onclick: close }, '閉じる')), ...kids.filter(Boolean))); document.body.append(m); }
addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
async function invite() {
  const s = net.s; let base = location.origin, warn = '', out = false;
  try { const i = await (await fetch('/api/info')).json(); if (i.outside) out = true; else if (i.public) { base = i.public; out = true; } else if (/^(localhost|127\.|\[::1\])/.test(location.hostname)) { if (i.urls[0]) base = i.urls[0]; else warn = 'PCがネットワークにつながっていないため、ほかの端末からは開けません。'; } } catch { warn = 'サーバーに確認できませんでした。'; }
  const url = `${base}/?r=${s.inv}`; modal('仲間を招待', [h('div.codebox', {}, h('small', { text: '合言葉' }), h('b.sel', { id: 'roomcode', text: s.code })), warn ? h('p.note', { text: warn }) : h('p.note', { text: out ? 'このURLを友達に送ると、どこからでも参加できます。知っている人はだれでも入れるので、友達だけに送ってください。URLはサーバーを起動するたびに変わります。' : '同じWi-Fiのスマホで、このQRコードを読み取ると参加できます。離れた場所の友達と遊ぶ時は、PCで start-online.bat を開いてください。' }), h('div.qr', {}, qrSvg(url) || ''), h('p.url.sel', { text: url }), h('button.big', { onclick: () => copy(url) }, '参加用のURLをコピー')]);
}
function dex() { modal(`星つり図鑑 ${Object.keys(net.s.dex).length}/${Object.keys(FISHES).length}`, dexGrid()); }
function games() { const s = net.s; modal('みんなで遊ぶ', [h('p.note', { text: s.un.event ? 'いつでも始められます(1回のあと、90秒休み)。全員の画面で始まります。' : '「装置」を直し進めると、遊べるようになります。' }), h('div.gms', {}, ['meteor', 'mole', 'sync', 'code', 'fuse', 'valve'].map((k) => h('button.big', { id: 'play-' + k, disabled: !s.un.event, onclick: () => { act('play', { k }); close(); go('stage'); } }, GUIDES[k][0])))]); }
function book() { const s = net.s, n = Object.keys(s.ach).length; modal(`実績帳 ${n}/${ACHS.length}`, [h('p.note', { text: `集めた実績で、全生産+${Math.round(n * ACH_BONUS * 100)}%。夜が変わっても消えません。` }), h('div.achs', {}, ACHS.map((a) => { const v = Math.min(a.goal, s.tot[a.key] || 0), ok = !!s.ach[a.id]; return h('div.ach' + (ok ? '.ok' : ''), {}, h('b', { text: (ok ? '★ ' : '') + a.name }), h('small', { text: a.desc }), h('small.av', { text: ok ? '達成' : `${v.toLocaleString('ja-JP')}/${a.goal.toLocaleString('ja-JP')}` }), h('span.bar', {}, h('i', { style: `width:${(v / a.goal) * 100}%` }))); }))]); }
function howto() { if (raftOn()) { raftHowto(); return; } modal('遊び方', [h('p.note', { text: '基本は「掘る → 設備を買う → 注いで直す」のくり返し。その間に星をつって、だべりましょう。だれも触っていない時は、助手がゆっくり進めます。' }), h('div.gds', {}, allGuides(net.s)), h('p.note', { text: '新しい物は、直し進めると増えていきます。' })]); }
function padInfo() {
  modal('コントローラー', [h('p.note', { id: 'pad-status', text: pad.status() }), h('dl.keys', {}, (raftOn() ? PAD_RAFT : PAD_KEYS).flatMap(([k, t]) => [h('dt', { text: k }), h('dd', { text: t })])), pad.connected() && h('button.big', { id: 'pad-redo', onclick: () => pad.redo() }, 'ボタンを決め直す')]);
}
const TABS = ['stage', 'eq', 'up', 'mech', 'crew'];
const pad = startPad({ // コントローラーからの入口。動きは指やキーボードと同じ物を使う
  ready: () => !!((G || raftOn()) && net.s && net.me()), myRole: () => net.me()?.role, close, modal, menu, role: () => { if (G) roleMenu(); }, skill: () => { if (G) doSkill(); else $('#btn-dex')?.click(); },
  tap(rep) { if (raftOn()) { mainAct(rep); return; } if (!rep && (G.rod.pull() || openChest())) return; const e = net.s.event; if (e?.type === 'meteor' && mets.length && net.now() > e.start) { if (!rep) mets[0].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return; } oneTap(); },
  stage() { if (G && mode() === 'phone') go('stage'); },
  panel: () => (G && G.panel[tab]?.getBoundingClientRect().width ? G.panel[tab] : null),
  turn(d) { if (!G) return; const a = TABS.filter((k) => G.nav[k].getBoundingClientRect().width); go(a[(a.indexOf(tab) + d + a.length) % a.length]); },
  changed() { if ($('#pad-status')) padInfo(); },
});
function menu() {
  const tk = net.token.replace(/(.{4})(?=.)/g, '$1-'), name = h('input', { maxlength: 10, value: net.me().name }); const sw = (k, t) => { const b = h('button.big.sw', { id: 'sw-' + k, onclick: () => { setSnd(k, !snd[k]); up(); sfx('up'); } }); const up = () => { b.textContent = `${t}: ${snd[k] ? '入' : '切'}`; cls(b, 'on', snd[k]); }; up(); return b; };
  const show = h('b.sel', { id: 'token', text: '●●●●-●●●●-●●●●' });
  modal('メニュー', [h('div.two', {}, sw('fx', '効果音'), sw('music', '音楽'), sw('show', '派手な演出'), sw('vib', '振動')), h('div.two', {}, h('button.big.pri', { id: 'btn-howto', onclick: howto }, '遊び方'), h('button.big', { id: 'btn-pad', onclick: padInfo }, 'コントローラー')), h('h3', { text: '引き継ぎコード' }), h('p.note', { text: '別の端末で入れると、同じ人として遊べます。他の人には見せないでください。' }), h('div.codebox', {}, show), h('div.two', {}, h('button.big', { id: 'btn-showtok', onclick: () => set(show, tk) }, 'コードを見る'), h('button.big', { onclick: () => copy(tk) }, 'コピー')), h('h3', { text: '名前' }), h('div.two', {}, name, h('button.big', { onclick: () => { act('rename', { name: name.value }); toast('名前を変えました'); } }, '変える')), h('h3', { text: '部屋' }), h('div.two', {}, h('button.big', { onclick: () => { const t = net.session(); close(); leave(); store.set('yoake.session', t); title(); } }, 'タイトルへ戻る'), h('button.big.bad', { onclick: () => modal('席を空けて出る?', [h('p.note', { text: '9人の席を1つ空けます。引き継ぎコードを控えておけば、席が空いている時に戻れます。' }), h('div.codebox', {}, h('b.sel', { text: tk })), h('button.big.bad', { onclick: () => { send({ t: 'leave' }); close(); } }, '出る'), h('button.big', { onclick: close }, 'やめる')]) }, '席を空けて出る'))]);
}

// ==================== 通信とのつなぎ ====================
let raf = 0; const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
const fxs = (a) => { for (const f of a) try { FX[f.k]?.(f); } catch (e) { console.error(e); } };
net.on = {
  full(fx) { if (net.s.kind === 'raft') { if (!raftOn()) { G = null; startRaft({ menu, invite, modal, close }); if (location.search) history.replaceState(null, '', location.pathname); } else raftRender(); raftFx(fx); return; } if (!G) { build(); if (location.search) history.replaceState(null, '', location.pathname); } for (const k of RES) delete shown[k]; render(); fxs(fx); },
  state(_, fx) { if (raftOn()) { raftRender(); if (fx.length) raftFx(fx); return; } if (document.visibilityState === 'visible') later(); if (fx.length) fxs(fx); },
  status(on) { if (G || raftOn()) cls($('#game'), 'offline', !on); }, left() { title(); },
  no(a, err) { if (err === 'short' && a === 'pour') toast('資源が足りません'); else if (err === 'full' && a === 'power') toast('電力が残っていません'); else if (err === 'busy') toast('ほかのことが終わってから試してください'); if (['short', 'busy', 'full', 'wait'].includes(err)) sfx('no'); },
  error(code, msg) { if (code === 'same' && net.asked) { const m = net.asked; modal(msg, [h('p.note', { text: `前に「${m.name}」という名前で遊んだ本人ですか?` }), h('button.big.pri', { id: 'btn-same', onclick: () => { close(); enter({ ...m, same: true }); } }, '本人です(つづきから遊ぶ)'), h('button.big', { id: 'btn-other', onclick: () => { close(); enter({ ...m, same: false }); } }, '別の人です(新しく始める)')]); set($('#err') || h('i'), ''); return; } const e = $('#err'); if (e) set(e, msg); else if (G) toast(msg, 'bad'); else title(msg); },
};
const saved = net.session();
if (saved?.token && !new URLSearchParams(location.search).get('r')) { net.token = saved.token; title(); set($('#err'), 'つないでいます…'); enter(null); } else title();
if (new URLSearchParams(location.search).has('debug')) { window.__net = net; Object.defineProperty(window, '__scene', { get: () => scene }); }
