// よあけいかだの画面と操作。海を押せば投げる・引く。ほかの作業をしながらでも進む
import { B, fmt } from '/shared/big.js';
import { SEAS, CATCH, CATCHES, GOODS, GOOD, HATS, SKIES, COST, SAIL, RSTAMPS, wants, shadowAt } from '/shared/raft.js';
import { net, act, store } from './net.js';
import { $, h, set, cls, css, list, hold, toast } from './ui.js';
import { sfx, snd } from './audio.js';
import { banner, buzz, confetti, sparks } from './juice.js';
import { fishArt } from './fishart.js';
import { world, raft as drawRaft, person, shadow, bobber, crate, img, itemIcon, hatIcon, HUES, FLOOR } from './raftart.js';

const n = (v) => fmt(B(Math.floor(v))), len = (cm) => (cm >= 1e10 ? '139万km' : cm >= 1e5 ? `${(cm / 1e5).toFixed(1)}km` : cm >= 1000 ? `${(cm / 100).toFixed(1)}m` : `${cm}cm`);
const SIZE = ['小物', '中物', '大物', 'ぬし', '太陽'];
const TIPS = { // 最初の1回だけ出る説明: [すること, 得なこと]
  cast: ['黒い影を押すと、そこへ糸を投げる', '大きい影ほど、いい物が釣れる。放っておいても、竿は勝手に投げる'], pull: ['「引く!」を押す。海のどこを押してもいい', '押さなくても、少したてば自分で上がる'], buy: ['下の札を押すと、いかだに物が増える', '貝はみんなの物。だれが買ってもいい'],
  boss: ['みんなで「引く!」を押す', '大きな貝のごほうび。放っておいても上がるので、逃げない'], box: ['流れてきた箱を押す', '貝か、かぶれる帽子が入っている'], sky: ['いつもどおり釣るだけ', '上に出ている時間だけ、海がにぎやかになる'], dish: ['「うまい」か「まずい」を押す', 'なべができると、少しの間もらえる貝が1.5倍'],
  crown: ['何もしなくていい', '4分ごとに、いちばん大きい物を釣った人が王冠をかぶる'], hat: ['「図鑑」を開くと、帽子を選べる', '見た目だけが変わる'], sail: ['「帆を上げる」を押す', '次の海では、釣れる物も景色もぜんぶ変わる'], help: ['「手伝う」を押すと、仲間の大物を一緒に引ける', 'もらえる貝が増える'],
};
let api, G = null, raf = 0, last = 0, W = 0, H = 0, V = {}, T0 = performance.now(), bub = [], leaps = [], hops = {}, pops = {}, trip = null, tips = [], tipOn = null, shown = 0, seen = store.get('yoake.raft.tips', {}), warm = 0, feedT = 0;
const s = () => net.s, me = () => net.me(), nm = (id) => s()?.players[id]?.name ?? 'だれか', T = () => (performance.now() - T0) / 1000;
const crew = () => Object.values(s().players).filter((p) => p.online).sort((a, b) => (a.id < b.id ? -1 : 1));

export function startRaft(a) {
  api = a; stopRaft(); bub = []; leaps = []; pops = {}; trip = null; shown = s().shell; G = {};
  G.cv = h('canvas', { id: 'sea', 'aria-label': '海。影を押すと糸を投げる' }); G.shell = h('b', { id: 'shell' }); G.rate = h('small'); G.sea = h('b'); G.dots = h('span.rdots'); G.goal = h('small');
  G.main = h('button.rmain', { id: 'btn-fish' }, (G.mt = h('b')), (G.ms = h('small')), (G.mb = h('i'))); hold(G.main, (rep) => mainAct(rep), { now: true, first: 260, every: 170, min: 130 });
  G.cards = h('div.rcards'); G.feed = h('div.rfeed', { 'aria-live': 'polite' }); G.got = h('div.rgot'); G.tip = h('div.rtip', { role: 'status' }); G.sky = h('div.rsky'); G.dish = h('div.rdish');
  G.q = h('b.rq'); G.qa = h('button', { id: 'rq-a', onclick: () => act('talk', { v: 'a' }) }); G.qb = h('button', { id: 'rq-b', onclick: () => act('talk', { v: 'b' }) }); G.next = h('button', { id: 'rq-next', onclick: () => act('nexttalk') }, '別の話題');
  G.log = h('div.rlog'); G.inp = h('input', { id: 'rsay', maxlength: 60, placeholder: 'ひとこと…', autocomplete: 'off' }); const go = () => { const v = G.inp.value.trim(); if (v && act('say', { text: v })) G.inp.value = ''; }; G.inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) go(); });
  G.talk = h('section.rtalk', { 'aria-label': 'だべり台' }, h('div.rhead', {}, G.q, h('button.rx', { id: 'rtalk-x', onclick: () => talkOpen(false) }, '閉じる')), h('div.rans', {}, G.qa, G.qb, G.next), G.log, h('div.rst', {}, RSTAMPS.map((t, i) => h('button', { onclick: () => act('stamp', { i }) }, t))), h('div.rsay', {}, G.inp, h('button.pri', { id: 'rsay-go', onclick: go }, '送る')));
  G.root = h('div.raft', { id: 'game' }, G.cv, h('header.rtop', {}, h('div.rshell', {}, h('i.shellic', { 'aria-hidden': 'true' }), h('div', {}, G.shell, G.rate)), h('div.rgoal', {}, G.sea, G.dots, G.goal), h('div.rbtn', {}, h('button', { id: 'btn-invite', onclick: api.invite }, '招待'), h('button', { id: 'btn-menu', onclick: api.menu }, 'メニュー'))), G.sky, G.feed, G.got, G.dish, G.talk,
    h('footer.rdock', {}, G.tip, G.cards, h('div.rrow', {}, h('button.rside', { id: 'btn-dex', onclick: () => dex() }, h('b', { text: '図鑑' }), (G.dn = h('small'))), G.main, h('button.rside', { id: 'btn-talk', onclick: () => talkOpen(!G.talk.classList.contains('open')) }, h('b', { text: '話す' }), (G.tn = h('small', { text: 'ひとこと' }))))));
  G.cv.addEventListener('pointerdown', tap); $('#app').replaceChildren(G.root); document.body.dataset.view = 'raft'; size(); render(); tip('cast'); loop();
}
export function stopRaft() { cancelAnimationFrame(raf); raf = 0; G = null; tips = []; tipOn = null; }
export const raftOn = () => !!(G && net.s?.kind === 'raft');
const talkOpen = (on) => { cls(G.talk, 'open', on); if (on) G.log.scrollTop = 1e6; };

// ---- 初めての説明。海をふさがない細い帯で、1つずつ出す ----
function tip(k) { if (seen[k] || tips.includes(k) || tipOn === k) return; tips.push(k); nextTip(); }
function nextTip() {
  if (!G || tipOn || !tips.length) return; const k = (tipOn = tips.shift()), [a, b] = TIPS[k]; let done = false;
  const ok = () => { if (done) return; done = true; seen[k] = 1; store.set('yoake.raft.tips', seen); tipOn = null; if (G) { G.tip.replaceChildren(); cls(G.tip, 'on', false); setTimeout(nextTip, 900); } };
  G.tip.replaceChildren(h('div', {}, h('b', { text: a }), h('small', { text: b })), h('button.pri', { id: 'tip-ok', onclick: ok }, 'わかった')); cls(G.tip, 'on', true); G.tipOk = ok; setTimeout(ok, 30000);
}
export function raftHowto() { api.modal('遊び方', [h('p.note', { text: 'いかだで釣りをしながら、朝をめざします。釣ると貝が増え、貝で物を買い、6つそろうと次の海へ。最後の海で、太陽を釣り上げます。手を止めていても進み、失敗も時間切れもありません。' }), ...Object.values(TIPS).map(([a, b]) => h('div.rhow', {}, h('b', { text: a }), h('small', { text: b })))]); }

// ---- 押した時 ----
const freeShadow = () => { const now = net.now(); return s().shadows.filter((q) => { const x = shadowAt(q, now)[0]; return !q.by && x > 0.03 && x < 0.97; }).sort((a, b) => b.z - a.z || a.i - b.i)[0]; };
const bigMate = () => crew().find((p) => p.id !== net.pid && p.line?.max && p.line.z === 2);
function mode() { const S = s(), l = me().line; if (S.boss) return 'boss'; if (l?.max) return 'pull'; if (bigMate()) return 'help'; if (S.box) return 'box'; if (l?.i) return 'wait'; return 'cast'; }
function throwAt(x, y, q) { if (act('cast', { x, y, i: q?.i ?? null })) { sfx('pour'); if (q) done('cast'); } }
function tug() { act('pull'); sfx('tap', 0, 0, (warm = Math.min(60, warm + 4))); buzz(12); done('pull'); if (mode() === 'boss') done('boss'); if (mode() === 'help') done('help'); }
const done = (k) => { if (tipOn === k) G.tipOk?.(); }; // 説明どおりにできたら、説明を片づける
export function mainAct(rep) {
  if (!G || !me()) return; const m = mode();
  if (m === 'boss' || m === 'pull' || m === 'help') { tug(); return; } if (rep) return; warm = 0;
  if (m === 'box') { act('box'); return; }
  if (m === 'cast') { const q = freeShadow(); if (q) throwAt(...shadowAt(q, net.now()).map((v) => Math.min(1, Math.max(0, v))), q); else throwAt(0.2 + Math.random() * 0.6, 0.3 + Math.random() * 0.4); }
}
function tap(e) {
  if (e.button) return; const b = G.cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, S = s(), m = mode(), near = (p, q) => Math.hypot(p[0] - x, p[1] - y) < q;
  if (S.box && near(wpos(S.box.x, S.box.y), 48)) { act('box'); return; }
  if (m === 'boss' || m === 'pull') { tug(); sparks([e.clientX, e.clientY], '#fff', 5, 0.7); return; }
  if (y < V.y) { const p = V.seat && Object.entries(V.seat).find(([, a]) => Math.abs(a[0] - x) < 20 && y > a[1] - 48 * V.pk && y < a[1] + 20); if (p) { if (p[0] === net.pid) dex(); else act('poke', { id: p[0] }); } return; }
  const now = net.now(); let best = null, bd = 58; for (const q of S.shadows) if (!q.by) { const a = wpos(...shadowAt(q, now)), d = Math.hypot(a[0] - x, a[1] - y); if (d < bd + q.z * 12 && d < 80) { bd = d; best = q; } }
  const px = Math.min(1, Math.max(0, (x - V.xl) / (V.xr - V.xl))), py = Math.min(1, Math.max(0, (y - V.y - 34) / (V.yb - V.y - 60)));
  if (best) throwAt(px, py, best); else if (m === 'help') tug(); else if (!me().line?.i) throwAt(px, py); 
}
const buy = (g) => { if (s().shell < COST[g.id]) { sfx('no'); toast(`あと ${n(COST[g.id] - s().shell)} 貝`); return; } act('buy', { id: g.id }); done('buy'); };

// ---- 数字と札 ----
export function render() {
  if (!G) return; const S = s(), p = me(), W3 = wants(S), own = GOODS.filter((g) => g.sea === S.sea && S.own[g.id]).length, end = S.sea === SEAS.length - 1;
  set(G.rate, `勝手に +${n(S.auto * 60)}/分`); set(G.sea, S.dawn ? '朝になった' : (S.night > 1 ? `${S.night}夜目 ` : '') + SEAS[S.sea].name); if (G.dots._n !== own + '/' + S.sea) { G.dots._n = own + '/' + S.sea; G.dots.replaceChildren(...[0, 1, 2, 3, 4, 5].map((i) => h('i' + (i < own ? '.on' : '')))); }
  set(G.goal, S.dawn ? `${Math.round(S.dawn.sec / 60)}分で着いた` : own < 6 ? `あと${6 - own}個で${end ? '太陽を釣れる' : '次の海へ'}` : end ? '太陽を釣ろう' : '出航できる'); set(G.dn, `${Object.keys(S.dex).length}/${CATCH.length}`);
  const cards = S.dawn ? [{ id: 'next' }] : S.boss?.sun ? [] : W3.length ? W3 : [{ id: 'sail' }];
  list(G.cards, cards, (g) => g.id, card, (e, g) => { const cost = g.id === 'next' ? 0 : g.id === 'sail' ? SAIL[S.sea] : COST[g.id], can = S.shell >= cost; cls(e, 'can', can); css(e, '--q', Math.min(1, cost ? S.shell / cost : 1)); if (g.id === 'sail') { set(e._t1, end ? '太陽に糸をたらす' : `帆を上げて「${SEAS[S.sea + 1].name}」へ`); set(e._t2, end ? 'いよいよ、朝を釣る' : SEAS[S.sea + 1].note); set(e._t3, n(cost)); if (can) tip('sail'); } else if (g.id !== 'next' && can) tip('buy'); });
  cls(G.cards, 'one', ['next', 'sail'].includes(cards[0]?.id));
  const m = mode(), L = p.line, t = { boss: [S.boss?.sun ? '太陽を引く!' : 'みんなで引く!', 'ぬしがかかった'], pull: ['引く!', ['小物', '中物', '大物'][L?.z] + 'がかかった'], help: ['手伝う!', `${nm(bigMate()?.id)}に大物がかかった`], box: ['箱を拾う', '何か流れてきた'], wait: ['待っている…', '影が近づいている'], cast: ['投げる', L ? '影をねらって投げ直す' : 'いちばん大きい影へ'] }[m];
  if (S.boss?.sun) t[1] = '朝が、かかっている'; set(G.mt, t[0]); set(G.ms, t[1]); if (G.main._m !== m) { G.main._m = m; G.main.dataset.m = m; } css(G.mb, 'width', m === 'boss' ? `${100 - (S.boss.hp / S.boss.max) * 100}%` : m === 'pull' ? `${100 - (L.hp / L.max) * 100}%` : '0%');
  if (m === 'help') tip('help');
  const time = S.time, sk = S.sky && !S.boss ? S.sky : null; cls(G.sky, 'on', !!sk); if (sk) set(G.sky, `${SKIES[sk.k].name} — ${SKIES[sk.k].note}`);
  const d = S.dish && time < S.dish.end ? S.dish : null; cls(G.dish, 'on', !!d); if (d && G.dish._n !== d.n + ':' + !!d.ate[net.pid]) { G.dish._n = d.n + ':' + !!d.ate[net.pid]; G.dish.replaceChildren(h('div', {}, h('small', { text: 'できあがり。もらえる貝×1.5' }), h('b', { text: d.name })), ...(d.ate[net.pid] ? [] : [h('button', { id: 'eat-good', onclick: () => act('eat', { v: 'good' }) }, 'うまい'), h('button', { id: 'eat-bad', onclick: () => act('eat', { v: 'bad' }) }, 'まずい')])); }
  const many = Object.keys(S.players).length > 1; cls(G.root, 'solo', !many); const k = S.talk; if (k) { set(G.q, k.q); const c = (v) => Object.values(k.ans).filter((x) => x === v).length; for (const [b, v] of [[G.qa, 'a'], [G.qb, 'b']]) { cls(b, 'hide', !k.a); if (k.a) set(b, k[v] + (c(v) ? ` ${c(v)}` : '')); cls(b, 'on', k.ans[net.pid] === v); } }
  const stick = G.log.scrollHeight - G.log.scrollTop - G.log.clientHeight < 40; list(G.log, S.chat, (c) => c.i, (c) => h('p', {}, h('b', { text: c.name, style: `color:${HUES[c.hue]}` }), ' ' + c.text)); if (stick) G.log.scrollTop = 1e6;
}
function card(g) {
  if (g.id === 'next') return h('button.rcard.wide', { id: 'btn-next', onclick: () => act('next') }, h('span', {}, h('b', { text: '次の夜へ出発する' }), h('small', { text: 'いかだは最初から。図鑑と帽子は残り、貝が25%増える' })));
  if (g.id === 'sail') { const e = h('button.rcard.wide', { id: 'btn-sail', onclick: () => { if (s().shell < SAIL[s().sea]) { sfx('no'); toast(`あと ${n(SAIL[s().sea] - s().shell)} 貝`); } else { act('sail'); done('sail'); } } }); e.append(h('span', {}, (e._t1 = h('b')), (e._t2 = h('small'))), (e._t3 = h('em'))); return e; }
  return h('button.rcard', { id: 'buy-' + g.id, onclick: () => buy(g) }, itemIcon(g.id), h('span', {}, h('b', { text: g.name }), h('small', { text: g.note })), h('em', { text: n(COST[g.id]) }));
}
export function dex() {
  const S = s(), p = me(), have = Object.keys(S.dex).length, info = h('p.note', { id: 'dex-info', text: '押すと、ひとことが見られます。' });
  const hat = h('div.rhats', {}, [[null, 'なし'], ...HATS.filter(([k]) => p.hats.includes(k))].map(([k, name]) => h('button' + (p.hat === k ? '.on' : ''), { 'data-hat': k || 'none', onclick: (e) => { act('hat', { k }); for (const b of hat.children) cls(b, 'on', b === e.currentTarget); } }, k ? hatIcon(k) : h('i.nohat'), h('small', { text: name }))));
  const sea = SEAS.map((x, i) => (i <= S.sea || CATCH.some((q) => q.sea === i && S.dex[q.id]) ? h('div', {}, h('h3', { text: x.name }), h('div.rdex', {}, CATCH.filter((q) => q.sea === i).map((q) => { const d = S.dex[q.id]; return h('button' + (d ? '' : '.no'), { onclick: () => { info.textContent = d ? `${q.name}(${SIZE[q.size]}) — ${q.note}。最大 ${len(d.cm)} / ${d.by}、${d.n}回${d.k ? `、きらきら ${d.k}回` : ''}` : `まだ釣れていない${SIZE[q.size]}`; } }, fishArt(q, 40, !d), h('small', { text: d ? q.name : '???' })); }))) : null));
  api.modal(`図鑑 ${have}/${CATCH.length}`, [h('h3', { text: '帽子' }), p.hats.length ? hat : h('p.note', { text: '流れてくる箱や大物から、ときどき見つかります。' }), info, ...sea]);
}

// ---- 起きたこと ----
const feed = (text, k = '') => { const e = h('div' + (k ? '.' + k : ''), { text }); G.feed.append(e); while (G.feed.children.length > (W < 600 ? 2 : 3)) G.feed.firstChild.remove(); setTimeout(() => e.classList.add('out'), 4600); setTimeout(() => e.remove(), 5000); };
const bubble = (id, text, ms = 7000) => { bub = bub.filter((b) => b.id !== id); bub.push({ id, text: [...text].length > 22 ? [...text].slice(0, 21).join('') + '…' : text, end: performance.now() + ms }); };
const away = () => document.visibilityState !== 'visible' || !document.hasFocus(); const TITLE = document.title; const call = (t) => { if (away()) document.title = t; };
addEventListener('focus', () => { document.title = TITLE; }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') document.title = TITLE; });
const FX = {
  bite() { sfx('alert'); buzz([30, 40, 30]); tip('pull'); call('● かかった!'); },
  land(f) {
    const x = CATCHES[f.id], mine = f.who === net.pid; leaps.push({ id: f.id, who: f.who, x: f.x, y: f.y, at: performance.now() }); if (f.help.length) feed(`${f.help.map(nm).join('・')}が手伝った`);
    if (mine) { sfx(f.kira || f.z === 2 ? 'prize' : 'chest', f.z + (f.kira ? 1 : 0)); if (f.z === 2 || f.kira) { buzz([40, 50, 80]); confetti(f.kira ? 70 : 40); } clearTimeout(feedT); G.got.replaceChildren(fishArt(x, 58), h('div', {}, h('small', { text: (f.first ? 'はじめて! ' : f.rec ? '記録更新! ' : '') + (f.kira ? 'きらきら ' : '') + len(f.cm) }), h('b', { text: x.name }), h('small', { text: x.note })), h('em', { text: '+' + n(f.v) })); cls(G.got, 'kira', f.kira); cls(G.got, 'on', false); void G.got.offsetWidth; cls(G.got, 'on', true); feedT = setTimeout(() => G && cls(G.got, 'on', false), 4200); warm = 0; }
    else { feed(`${nm(f.who)} 「${x.name}」${f.kira ? ' きらきら' : ''} ${len(f.cm)}`, f.kira || f.z === 2 ? 'hot' : ''); sfx('coin'); }
  },
  first() {}, help(f) { hops[f.who] = performance.now(); if (f.to2 === net.pid) { toast(`${nm(f.who)}が手伝いに来た`); sfx('stamp'); } },
  buy(f) { pops[f.id] = T(); sfx('step'); feed(`${f.who ? nm(f.who) : '猫'}が「${GOOD[f.id].name}」を買った`, 'hot'); if (f.id === 'pot') tip('dish'); },
  sail(f) { trip = { a: f.sea - 1, b: f.sea, at: performance.now() }; pops = {}; leaps = []; banner(SEAS[f.sea].name, SEAS[f.sea].note, { lv: 3, ms: 2600 }); sfx('section'); confetti(60); call('● 次の海に着いた'); },
  boss(f) { sfx('beast'); buzz([80, 60, 160]); banner(f.sun ? '太陽がかかった!' : 'ぬしがかかった!', 'みんなで引こう', { lv: 2, ms: 1500 }); if (!f.sun) tip('boss'); call('● ぬしがかかった'); },
  bossUp(f) { const x = CATCHES[f.id]; for (const p of crew()) hops[p.id] = performance.now(); if (f.sun) return; sfx('win'); confetti(110); leaps.push({ id: f.id, who: null, x: 0.5, y: 0.4, at: performance.now(), big: true }); banner(x.name, `${len(f.cm)}  +${n(f.v)} 貝`, { lv: 3, ms: 2600 }); feed(`みんなで「${x.name}」を釣り上げた`, 'hot'); },
  dawn() { trip = { a: s().sea, b: 6, at: performance.now() }; banner('朝が来た', 'みんなで太陽を釣り上げた', { lv: 3, ms: 4200 }); sfx('dawn'); confetti(180); },
  night(f) { trip = { a: 6, b: 0, at: performance.now() }; pops = {}; banner(`${f.n}夜目`, 'また、港から', { lv: 3, ms: 2400 }); },
  box() { sfx('stamp'); tip('box'); call('● 箱が流れてきた'); }, boxUp(f) { sfx('prize', 1); feed(`${f.who ? nm(f.who) : '猫'}が箱を開けた +${n(f.v)}`, 'hot'); if (f.who === net.pid) confetti(40); },
  sky() { sfx('mile'); tip('sky'); }, dish(f) { sfx('mile'); feed(`できた「${f.name}」`, 'hot'); }, hat(f) { feed(`${nm(f.who)}が「${f.name}」を拾った`, 'hot'); if (f.who === net.pid) tip('hat'); },
  crown(f) { tip('crown'); hops[f.who] = performance.now(); feed(`${f.same ? 'また' : ''}王冠は${nm(f.who)}! ${CATCHES[f.id].name} ${len(f.cm)}`, 'hot'); sfx('mile'); },
  say(f) { bubble(f.who, f.text); if (f.who !== net.pid) { sfx('stamp'); call(`● ${nm(f.who)}: ${f.text}`); } }, talkDone(f) { toast(f.same ? `全員いっしょ! +${n(f.v)} 貝` : `みんな答えた。+${n(f.v)} 貝`); sfx('mile'); },
  poke(f) { hops[f.to2] = performance.now(); bubble(f.to2, '!', 1600); if (f.to2 === net.pid) { toast(`${nm(f.who)}につつかれた`); buzz(40); } sfx('stamp'); }, welcome(f) { toast(`留守の間に +${n(f.v)} 貝`); },
};
const HID = { bite: () => '● かかった!', say: (f) => (f.who === net.pid ? null : `● ${nm(f.who)}: ${f.text}`), boss: () => '● ぬしがかかった', box: () => '● 箱が流れてきた', sail: () => '● 次の海に着いた', dawn: () => '● 朝が来た' };
export const raftFx = (a) => { if (!G) return; if (document.visibilityState !== 'visible') { for (const f of a) { const t = HID[f.k]?.(f); if (t) call(t); if (f.k === 'say') bubble(f.who, f.text); } return; } /* 裏にある間は、タブの名前だけで知らせる */ for (const f of a) try { FX[f.k]?.(f); } catch (e) { console.error(e); } };

// ---- 描く ----
function size() { const b = G.cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (W !== b.width || H !== b.height || G.cv.width !== Math.round(b.width * d)) { W = b.width; H = b.height; G.cv.width = Math.round(W * d); G.cv.height = Math.round(H * d); } V.d = d;
  const dk = G.root.querySelector('.rdock'), top = G.root.querySelector('.rtop').getBoundingClientRect().bottom - b.top, wide = W >= 900; V.yb = wide ? H - 96 : dk.getBoundingClientRect().top - b.top + (G.tip.classList.contains('on') ? G.tip.offsetHeight : 0); V.top = top; V.y = Math.round(top + (V.yb - top) * (wide ? 0.62 : 0.56)); V.xl = wide ? (G.root.classList.contains('solo') ? 30 : 366) : 8; V.xr = wide ? W - 326 : W - 8; V.cx = (V.xl + V.xr) / 2; }
const wpos = (x, y) => [V.xl + x * (V.xr - V.xl), V.y + 34 + y * (V.yb - V.y - 60)];
const persp = (y) => (0.75 + 0.45 * ((y - V.y) / Math.max(1, V.yb - V.y))) * (W >= 900 ? 1.25 : 0.9);
function loop() { raf = requestAnimationFrame(loop); const now = performance.now(); if (!G || !net.s || document.visibilityState !== 'visible' || now - last < 30) return; const dt = Math.min(0.2, (now - last) / 1000); last = now; try { draw(dt, now); } catch (e) { cancelAnimationFrame(raf); console.error(e); } }
function draw(dt, now) {
  size(); const c = G.cv.getContext('2d'), S = s(), t = T(), sn = net.now(), sea = S.dawn ? 6 : S.sea; c.setTransform(V.d, 0, 0, V.d, 0, 0);
  const aim = S.shell + (net.online ? (S.auto * (performance.now() - net.got)) / 1000 : 0); shown += (aim - shown) * Math.min(1, dt * 7); if (Math.abs(aim - shown) < 1 || shown > aim) shown = aim; set(G.shell, n(shown)); snd.lit = S.sea / 6;
  let q = 1, a = sea, b = sea; if (trip) { q = (now - trip.at) / 2600; if (q >= 1) trip = null; else { a = trip.a; b = trip.b; q = q * q * (3 - 2 * q); } } world(c, W, H, V.y, t, a, b, a === b ? 1 : q);
  // 水の中
  for (const o of S.shadows) if (!o.by) { const [x, y] = shadowAt(o, sn), [px, py] = wpos(x, y); shadow(c, px, py, o.z, persp(py), o.v > 0 ? 1 : -1, t, S.sky?.k === 'kira' && o.i % 3 === 0); }
  if (S.box) crate(c, ...wpos(S.box.x, S.box.y), persp(wpos(0, S.box.y)[1]), t);
  if (S.boss) { const [x, y] = wpos(0.5, 0.5), z = Math.min(2.6, (V.xr - V.xl) / 190), up = 1 - S.boss.hp / S.boss.max; if (S.boss.sun) { c.save(); c.globalAlpha = 0.6 + up * 0.4; const g = c.createRadialGradient(x, y - up * 60, 10, x, y - up * 60, 90 * z); g.addColorStop(0, '#fff7c0'); g.addColorStop(0.35, '#ffb93f'); g.addColorStop(1, 'rgba(255,120,60,0)'); c.fillStyle = g; c.fillRect(x - 90 * z, y - up * 60 - 90 * z, 180 * z, 180 * z); c.restore(); } else shadow(c, x + Math.sin(t * 1.3) * 26, y, 2, z, Math.cos(t * 1.3) > 0 ? 1 : -1, t * 1.6); const w = Math.min(300, V.xr - V.xl - 40); c.fillStyle = 'rgba(8,10,34,.7)'; c.beginPath(); c.roundRect(x - w / 2, y + 28 * z, w, 12, 6); c.fill(); c.fillStyle = '#ffcf4a'; c.beginPath(); c.roundRect(x - w / 2, y + 28 * z, Math.max(12, w * up), 12, 6); c.fill(); }
  // いかだと人
  const fl = S.sea + 1, k = Math.min((V.xr - V.xl) / 322, (V.y - V.top + 4) / (fl * FLOOR + 74), W < 600 ? 2.2 : 3), sway = Math.sin(t * 0.8) * 2, ry = V.y - 6 + sway, P = crew(), pk = (V.pk = Math.max(0.92, k * 0.86)); drawRaft(c, V.cx, ry, k, t, S.sea, S.own, pops);
  const rc = ['#c98a4f', '#a8e6ff', '#e6f7ff', '#ffe45c', '#ffffff', '#ff9d5a'].filter((_, i) => S.own['rod' + (i + 1)]).at(-1) || '#a9764a', gapx = Math.min(52 * k, (270 * k) / P.length); V.seat = {};
  P.forEach((p, i) => { const x = V.cx + (i - (P.length - 1) / 2) * gapx, y = ry - 1; V.seat[p.id] = [x, y]; const L = p.line, pull = !!(L?.max || S.boss), dir = L ? Math.sign(wpos(L.x, 0)[0] - x) || 1 : i % 2 ? 1 : -1, tx = x + dir * 20 * pk, ty = y - (pull ? 30 : 36) * pk;
    if (L || S.boss) { const [bx, by] = S.boss ? wpos(0.5, 0.45) : wpos(L.x, L.y), bk = persp(by), th = L ? Math.min(1, (sn - (V['c' + p.id]?.k === L.x ? V['c' + p.id].t : (V['c' + p.id] = { k: L.x, t: sn }).t)) / 450) : 1, ex = tx + (bx - tx) * th, ey = ty + (by - ty) * th - Math.sin(th * Math.PI) * 50; c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo((tx + ex) / 2, (ty + ey) / 2 + (pull ? 0 : 26), ex, ey); c.stroke();
      if (!S.boss) { const hx = L.i && S.shadows.find((o) => o.i === L.i); if (hx) { const u = Math.min(1, Math.max(0, (sn - hx.at) / 1600)), [sx, sy] = wpos(hx.x, hx.y); shadow(c, sx + (bx - sx) * u - 12, sy + (by + 8 - sy) * u, hx.z, bk, hx.x < L.x ? 1 : -1, t); } bobber(c, ex, ey, bk, t, HUES[p.hue], !!L.max); if (L.max) { c.fillStyle = '#ffe45c'; c.font = `900 ${Math.round(24 * bk)}px "Zen Maru Yoake",sans-serif`; c.textAlign = 'center'; c.fillText('!', ex, ey - 16 * bk - Math.abs(Math.sin(t * 6)) * 6); if (L.max > 1) { c.fillStyle = 'rgba(8,10,34,.7)'; c.fillRect(ex - 24, ey + 14, 48, 6); c.fillStyle = '#ffcf4a'; c.fillRect(ex - 24, ey + 14, 48 * (1 - L.hp / L.max), 6); } } } }
    c.strokeStyle = rc; c.lineWidth = 2.6 * pk; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + dir * 5 * pk, y - 8 * pk); c.quadraticCurveTo(x + dir * 14 * pk, y - (pull ? 34 : 24) * pk, tx, ty); c.stroke();
    const hp = hops[p.id] ? (now - hops[p.id]) / 500 : 1, flying = leaps.some((o) => o.who === p.id && now - o.at < 700), got = p.got && !flying ? p.got : null; person(c, x, y, pk, t, { hue: p.hue, hat: p.hat, crown: S.crown?.pid === p.id, sleep: p.idle, pull, hold: !!got, hop: hp < 1 ? hp : 0 });
    if (got && sn - got.at < 6000) { const z = 30 * pk, u = y - 60 * pk; if (got.kira) { c.save(); c.globalAlpha = 0.6; c.fillStyle = '#ffe45c'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(x + Math.cos(t * 2 + i) * z * 0.7, u + Math.sin(t * 2 + i) * z * 0.6, 2.4, 0, 7); c.fill(); } c.restore(); } c.drawImage(img(got.id), x - z / 2, u - z / 2 + Math.sin(t * 5) * 2, z, z); }
    c.font = `700 ${P.length > 6 && W < 600 ? 10 : W < 900 ? 12 : 14}px "Zen Maru Yoake",sans-serif`; c.textAlign = 'center'; const row = gapx < 78 && i % 2 ? 13 : 0; c.lineWidth = 3; c.strokeStyle = 'rgba(8,10,34,.75)'; c.fillStyle = p.id === net.pid ? '#ffe39a' : '#fff'; const nx = [...p.name].slice(0, 6).join(''); c.strokeText(nx, x, y + 13 * pk + 15 + row); c.fillText(nx, x, y + 13 * pk + 15 + row); });
  // 飛び上がる獲物
  leaps = leaps.filter((o) => now - o.at < (o.big ? 2400 : 700)); for (const o of leaps) { const u = (now - o.at) / (o.big ? 2400 : 700), [fx, fy] = wpos(o.x, o.y), e = V.seat[o.who], z = o.big ? 210 * Math.min(1.3, k) : 34 * pk, x = e ? fx + (e[0] - fx) * u : fx, y = e ? fy + (e[1] - 60 * pk - fy) * u - Math.sin(u * Math.PI) * 90 : fy - Math.sin(u * Math.PI) * (V.y - V.top) * 0.95; c.save(); c.translate(x, y); c.rotate(o.big ? Math.sin(u * 6) * 0.25 : u * 9); c.drawImage(img(o.id), -z / 2, -z / 2, z, z); c.restore(); }
  // ふきだし
  bub = bub.filter((o) => o.end > now && V.seat[o.id]); const put = []; c.font = '700 13px "Zen Maru Yoake",sans-serif'; c.textAlign = 'center'; for (const o of bub) { const [sx, sy] = V.seat[o.id], w = c.measureText(o.text).width + 20, x = Math.min(W - w / 2 - 4, Math.max(w / 2 + 4, sx)); let y = sy - 66 * pk; while (put.some((r) => Math.abs(r[0] - x) < (r[2] + w) / 2 + 4 && Math.abs(r[1] - y) < 28)) y -= 29; y = Math.max(V.top + 20, y); put.push([x, y, w]); c.fillStyle = '#fff3cf'; c.beginPath(); c.roundRect(x - w / 2, y - 15, w, 26, 11); c.fill(); c.beginPath(); c.moveTo(sx - 5, y + 10); c.lineTo(sx + 5, y + 10); c.lineTo(sx, y + 17); c.fill(); c.fillStyle = '#40204a'; c.fillText(o.text, x, y + 3); }
}
let space = 0; addEventListener('keydown', (e) => { if (!raftOn() || e.code !== 'Space' || e.target.closest?.('input') || $('.modal')) return; e.preventDefault(); const t = performance.now(); if (e.repeat && t - space < 170) return; space = t; mainAct(e.repeat); });
