// だべり台(話題・会話)と、星つりの画面、図鑑
import { net, act, store } from './net.js';
import { h, set, cls, list } from './ui.js';
import { sfx } from './audio.js';
import { TALKS } from '/shared/talk.js';
import { FISH, RANKS, DEX_BONUS } from '/shared/fish.js';
import { SKY, SECTIONS, STAMPS } from '/shared/data.js';
import { fishArt } from './fishart.js';

const nm = (id) => net.s?.players[id]?.name ?? 'だれか';
export function talkBoard({ onDex, onChange }) {
  const T = { open: store.get('yoake.talk', true), feed: [], last: 0, unread: 0 };
  const q = h('b.tq'), a = h('button.ta', { id: 'talk-a', onclick: () => vote(0) }), b = h('button.ta', { id: 'talk-b', onclick: () => vote(1) }), next = h('button.tn', { id: 'talk-next', onclick: () => { if (act('nexttalk')) sfx('up'); } }, '別の話題');
  const log = h('ul.tlog', { id: 'tlog', 'aria-live': 'polite' }), inp = h('input', { id: 'say', maxlength: 60, placeholder: 'ひとこと…', autocomplete: 'off', enterkeyhint: 'send', 'aria-label': 'ひとこと書く' });
  const say = (text) => { text = text.trim(); if (!text) return; act('say', { text }); };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { say(inp.value); inp.value = ''; } });
  const quick = h('div.tst', {}, STAMPS.map((t) => h('button', { onclick: () => { say(t); cls(el, 'st', false); } }, t)));
  const el = h('div.talk', { id: 'talk' }, h('div.tt', {}, q, h('div.tab2', {}, a, b, next)), log, quick, h('div.tin', {}, h('button.ts', { id: 'talk-quick', 'aria-label': 'ひとことの候補', onclick: () => el.classList.toggle('st') }, '定型'), inp, h('button.pri', { id: 'say-go', onclick: () => { say(inp.value); inp.value = ''; } }, '送る'), h('button.ts', { id: 'talk-close', onclick: () => flip(false) }, 'しまう')));
  const opener = h('button.tgo', { id: 'talk-open', onclick: () => flip(true) }, h('b', { text: 'だべる' }), h('i.badge')), dex = h('button.dgo', { id: 'btn-dex', onclick: () => onDex() }, h('b', { text: '図鑑' }), h('small'));
  const flip = (v) => { T.open = v; store.set('yoake.talk', v); T.unread = 0; onChange(); };
  function vote(v) { const t = net.s?.talk; if (t && act('talk', { n: t.n, v })) sfx('buy', 4); }
  const push = (x) => { T.feed.push({ key: 'k' + ++T.last, ...x }); if (T.feed.length > 40) T.feed.shift(); draw(); };
  let stick = true; log.addEventListener('scroll', () => { if (log.clientHeight) stick = log.scrollHeight - log.scrollTop - log.clientHeight < 12; }); // 上へさかのぼって読んでいる間は、勝手に動かさない
  const draw = () => { list(log, T.feed, (x) => x.key, (x) => (x.sys ? h('li.sys', { text: x.text }) : h('li', {}, h('b', { text: x.name }), x.text))); if (stick) log.scrollTop = log.scrollHeight; };
  return {
    el, opener, dex, T,
    sys: (text) => push({ sys: true, text }), said: (f) => { push({ name: nm(f.who), text: f.text }); if (!shown() && f.who !== net.pid) T.unread++; },
    load: () => { if (T.loaded) return; T.loaded = true; for (const c of net.s.chat || []) T.feed.push({ key: 'c' + c.i, name: c.name, text: c.text }); draw(); log.scrollTop = log.scrollHeight; },
    render() {
      const s = net.s, t = s.talk, many = Object.keys(s.players).length > 1, ok = many && !!t, on = ok && T.open, x = t && TALKS[t.i]; this.load();
      if (on !== T.was) { T.was = on; cls(el, 'on', on); if (stick) log.scrollTop = log.scrollHeight; } cls(opener, 'on', ok && !T.open); set(opener.lastChild, T.unread || ''); cls(opener.lastChild, 'on', T.unread > 0); set(dex.lastChild, `${Object.keys(s.dex).length}/${FISH.length}`); cls(dex, 'on', !!s.un.skill || Object.keys(s.dex).length > 0);
      if (!on) return false; set(q, x.q); const mine = t.votes[net.pid];
      for (const [btn, i, name] of [[a, 0, x.a], [b, 1, x.b]]) { cls(btn, 'hide', !x.a); if (!x.a) continue; const who = Object.keys(t.votes).filter((p) => t.votes[p] === i); cls(btn, 'on', mine === i); set(btn, name + (mine !== undefined && who.length ? ` ${who.length}` : '')); btn.title = who.map(nm).join('、'); }
      cls(el, 'free', !x.a); return true;
    },
  };
  function shown() { return T.open && el.offsetParent && getComputedStyle(el).visibility === 'visible' && document.visibilityState === 'visible'; }
}

// 引き上げるボタン。自分にかかった時と、仲間に大物がかかった時だけ出る
export function rod() {
  const t = h('b'), sub = h('small'), el = h('button.rod', { id: 'rod', onclick: () => pull() }, t, sub); let to = null;
  function pull() { if (!to) return false; if (to === net.pid) { act('reel', { n: net.me().fish.n }); sfx('skill', 2); } else { act('help', { who: to }); sfx('skill', 1); done = to + net.s.players[to].fish.n; } el.classList.remove('on'); hush = Date.now() + 700; return true; }
  let done = '', hush = 0;
  return { el, pull, on: () => !!to, render() {
    const s = net.s, me = net.me(), big = Object.values(s.players).find((p) => p.id !== net.pid && p.online && p.fish?.bite && p.fish.big && done !== p.id + p.fish.n); to = Date.now() < hush ? null : me.fish?.bite ? net.pid : big ? big.id : null; cls(el, 'on', !!to); if (!to) return;
    const mine = to === net.pid; cls(el, 'huge', mine ? me.fish.big : true); cls(el, 'mate', !mine); set(t, mine ? (me.fish.big ? '大物だ! 引き上げる' : '引き上げる') : `${nm(to)}の大物を手伝う`); set(sub, mine ? (me.fish.help ? `仲間${me.fish.help}人が手伝っている` : '何か かかった!') : '押すだけで、もらえる量が増える');
  } };
}
export const rankName = (x) => RANKS[x.rank].name;
let card = null;
export function catchCard(x, f) {
  card?.remove(); const e = (card = h('div.catch.r' + x.rank, { role: 'status' }, h('small.cr', { text: rankName(x) }), fishArt(x, 92), h('b', { text: x.name }), h('p', { text: x.note }), h('span', { text: `${f.cm}cm` + (f.first ? ' ・ 図鑑に初めて!' : f.best ? ' ・ 新記録!' : '') }))); document.querySelector('#stage')?.append(e);
  setTimeout(() => e.classList.add('out'), 3000); setTimeout(() => e.remove(), 3400);
}
export function dexGrid() {
  const s = net.s, n = Object.keys(s.dex).length;
  return [h('p.note', { text: `釣った物が増えるほど、全生産が増えます(いま+${Math.round(n * DEX_BONUS * 100)}%)。大きさは、部屋でいちばんの記録です。` }), h('div.dexg', {}, FISH.map((x) => { const d = s.dex[x.id]; return h('div.dx.r' + x.rank + (d ? '' : '.no'), {}, fishArt(x, 52, !d), h('b', { text: d ? x.name : '???' }), h('small', { text: d ? x.note : x.sky ? `「${SKY[x.sky].name}」の空で釣れる` : x.sec > s.sec && s.night.n < 2 ? `${SECTIONS[x.sec - 1].name}を直すと釣れる` : rankName(x) }), d && h('small.dw', { text: `${d.cm}cm ${d.who} ・ ${d.n}回` })); }))];
}
