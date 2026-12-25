// 初めての説明。すべて「すること」と「得なこと」の2つで書く。メニューの「遊び方」でも同じ物を見返せる
import { net, act } from './net.js';
import { icon as art } from './art.js';
import { sfx } from './audio.js';
import { MOUSE, CAT } from './events.js';
import { h, icon } from './ui.js';
// [名前, 絵, すること, 得なこと, 見せてよい条件(遊び方の一覧用)]
const on = (k) => (s) => s.un[k];
export const GUIDES = {
  fish: ['星つり', '✧', '糸は自動でたれている。「引き上げる」が出たら押すだけ。急がなくてよく、放っておくと助手が上げてくれる。', '自分で上げると、もらえる量が2倍。新しい物は図鑑にのり、全生産がずっと増える。', () => true],
  talk: ['だべり台', '…', '出てくる話題に、好きなほうを押して答える。文字も送れる。', '全員が答えると、資源が少しもらえる。答えなくても損はしない。', (s) => Object.keys(s.players).length > 1],
  spot: ['太陽の急所', '✷', '太陽の上で光る所を、輪が消える前にねらって押す。', '1回で10回ぶん。続けるほど増え、5回ごとに金色(3倍)が出る。', () => true],
  chest: ['宝箱', 'c2', 'ときどき現れる宝箱を押す。だれか1人が押せばOK。放っておくと助手が開ける。', '中の資源は全員がもらえる。金や虹なら大当たり!', on('parts')],
  fever: ['フィーバー', '★', 'タップや星つりで、下のゲージをいっぱいにする。', '15秒間、タップ×3・全生産×1.5。始まったら思いきり押そう!', on('parts')],
  skill: ['特技と連携', '✦', '左下の特技を押す。違う役割が12秒以内に続くと「連携」になる。', '3つの役割がつながると、全生産が2〜3倍。', on('skill')],
  sky: ['空もよう', '☾', 'ときどき空が変わり、1分間だけ得なことが変わる。上の1行に、何が得か出る。', '得な設備や役割に切りかえると、一気に進む。', on('event')],
  meteor: ['流星群', '☄', '降ってくる星を、みんなでタップする。', '目標まで集めると、資源と「全生産×2」。', on('event')],
  sync: ['せーの!', '◎', '縮んでいく輪が真ん中に重なる瞬間に、下の大きなボタンを押す。5回ある。', '全員のタイミングが合うほど、もらえる資源が増える。', on('event')],
  fuse: ['停電', '⚡', '3つの場所を連打して直す。', '自分の役割と同じ色の場所は、2倍速く直る。', on('event')],
  mole: ['影ねずみ', '●', '穴から出てきた、むらさきのねずみだけを押す。', '目標の数で大成功。寝ている猫を押すと、1匹もどってしまう。', on('event')],
  code: ['灯りの暗号', '◆', '4つの灯りが光る順番を覚えて、同じ順に押す。3問ある。', '1人ずつ答える。みんなの正解が多いほど、資源が増える。', on('event')],
  valve: ['圧力弁', '⬆', '目盛りが上がっていく。破裂する前に「止める」を押す。3回ある。', '高い所で止めるほど得。ただし35を過ぎると、いつ破裂するかわからない。', on('event')],
  trade: ['行商人', '⚖', '持ち物と交換する品を、みんなで1つ選ぶ。', '「もらう」だけの品もある。迷ったらそれでOK。', on('event')],
  ignite: ['全員点火', '♨', '区画の仕上げ。大きなボタンを、全員が12秒以内に押す。', '全員がそろうと、40秒間 全生産×3。', (s) => s.sec > 0 || s.night.n > 1],
  card: ['導き', '♢', '上の札を押して、カードから1枚を選ぶ。複数人なら多数決。4分たつと助手が決める。', '効き目は、この夜の間ずっと続く。迷ったら「×」の数が大きい物を。', (s) => s.cards.length || s.night.n > 1],
  exp: ['遠征', '⛺', '行き先を選んで、探検隊を送り出す。あとは待つだけ。', '早く帰る旅は確実。長い旅は大物をねらえる。', on('exp')],
  power: ['配電盤', '⚡', '電力を4か所に、+と−で割り当てる。いつでも変えられる。', '1か所に6つ集めると×1.4のおまけ。3つの資源を同じにすると全生産×1.25。', on('power')],
  gears: ['歯車盤', '⚙', '歯車を作り、押して選んでから、同じ種類・同じ強さの歯車を押すと合体する。', '合体するほど生産が増える。となりに違う種類を置くと+10%、増幅歯車ならもっと得。', on('gears')],
  drones: ['ドローン', '✈', '3機に、任せたい仕事を1つずつ選ぶ。', '面倒な買い物や注ぐ作業が自動になる。', on('drones')],
  heat: ['臨界運転', '♨', '出力を上げて、熱くなったら「冷やす」を連打する。', '出力が高いほど生産が増える。100度になると、しばらく止まる。', on('heat')],
  recast: ['鋳直し', '♻', '設備をすべて溶かして、最初から買い直す。', 'かわりに、生産がずっと大きくなる。設備が多い時ほど得。', on('recast')],
  beast: ['夜の獣', '☾', '45秒以内に、みんなでタップして追い払う。', '弱点の役割で押すと3倍効く。特技も効く。勝つと、生産がずっと増える。', on('beast')],
  lord: ['夜の主', '♛', '最後の戦い。姿が変わるので、上の言葉を見て攻め方を変えよう。', '影と風=弱点の役割で押す、岩=特技を使う。勝つと、夜明けの報酬が1.3倍。', (s) => s.night.n > 1],
  keep: ['形見', '♢', '次の夜に持っていく導きを、1枚えらぶ。', '次の夜の最初から効く。', (s) => s.night.n > 1 || s.dawn],
  night: ['次の夜', '☀', 'まず「曙光」で星図を買い、それから次の夜をえらぶ。', '星図の力は、ずっと残る。難しい夜ほど、もらえる曙光が多い。', (s) => s.night.n > 1 || s.dawn],
};
export const known = (k) => !!net.me()?.saw?.[k];
const mark = (k) => { if (known(k)) return; act('saw', { k }); const me = net.me(); if (me) (me.saw ??= {})[k] = 1; };
// 言葉より先に伝わるように、することを小さな絵で見せる
const svg = (w, body) => `<svg viewBox="0 0 ${w} 60" width="${w * 1.5}" height="90" aria-hidden="true">${body}</svg>`;
const FINGER = (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 0v13l-4-3q-3-1-3 2l8 11h11l3-9v-6q-1-3-4-2 0-3-4-2-1-2-4-1V0q-1.5-3-3 0z" fill="#fff" stroke="#1b0f3a" stroke-width="1.5"/></g>`;
const STAR = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r * 2}" fill="#ffb93f" opacity=".3"/><circle cx="${x}" cy="${y}" r="${r}" fill="#ffe39a"/>`;
const ball = (x, k) => `<circle cx="${x}" cy="30" r="15" fill="${{ ore: '#ffa95e', parts: '#6fe0c0', know: '#a9b4ff' }[k]}"/>`, arrow = (x) => `<path d="M${x} 30h12m-5-5 5 5-5 5" stroke="#fff3cf" stroke-width="3" fill="none"/>`;
const PIC = {
  fish: svg(150, '<path d="M20 56V30M14 30h12M26 26L74 8" stroke="#fff3cf" stroke-width="3" fill="none"/><path d="M74 8v26" stroke="#fff" stroke-width="1.5"/>' + STAR(74, 40, 7) + '<text x="92" y="34" font-size="22" font-weight="700" fill="#ff9d57">!</text>' + FINGER(116, 26)),
  talk: svg(150, '<rect x="8" y="8" width="60" height="28" rx="14" fill="#a9b4ff"/><path d="M22 34l-4 12 14-10z" fill="#a9b4ff"/><rect x="82" y="20" width="60" height="28" rx="14" fill="#ffcf6b"/><path d="M126 46l6 11-16-9z" fill="#ffcf6b"/>'),
  skill: svg(150, ball(20, 'ore') + arrow(42) + ball(75, 'parts') + arrow(97) + ball(130, 'know')),
  meteor: svg(120, STAR(25, 15, 6) + STAR(60, 26, 8) + STAR(98, 12, 5) + FINGER(60, 32)),
  sync: svg(120, '<circle cx="60" cy="30" r="13" fill="#fff3cf55" stroke="#fff3cf" stroke-width="3"/><circle cx="60" cy="30" r="25" fill="none" stroke="#ff9d57" stroke-width="3"/><path d="M27 30h7m-4-4 4 4-4 4M93 30h-7m4-4-4 4 4 4" stroke="#ff9d57" stroke-width="2.5" fill="none"/>'),
  fuse: svg(120, [['#ffa95e', 8, 20], ['#6fe0c0', 46, 34], ['#a9b4ff', 84, 12]].map(([c, x, y]) => `<rect x="${x}" y="5" width="28" height="50" rx="6" fill="#0b0f30" stroke="${c}" stroke-width="2"/><rect x="${x}" y="${55 - y}" width="28" height="${y}" rx="4" fill="${c}"/>`).join('')),
  code: svg(120, [['#ff7d7d', 8, 1], ['#6fb8ff', 36, 2], ['#ffd45e', 64, 3], ['#6fe0a0', 92, '']].map(([c, x, n]) => `<rect x="${x}" y="16" width="24" height="28" rx="6" fill="${c}" opacity="${n ? 1 : 0.35}"/><text x="${x + 12}" y="36" text-anchor="middle" font-size="16" font-weight="700" fill="#1b0f3a">${n}</text>`).join('')),
  valve: svg(120, '<rect x="40" y="3" width="40" height="54" rx="8" fill="#0b0f30" stroke="#8d92d8" stroke-width="2"/><rect x="42" y="25" width="36" height="30" rx="5" fill="#ffb45e"/><path d="M40 38h40" stroke="#ff8d86" stroke-width="2" stroke-dasharray="4 3"/><path d="M22 46V14m-6 7 6-7 6 7" stroke="#fff3cf" stroke-width="3" fill="none"/>'),
  ignite: svg(150, [20, 48, 76, 104, 132].map((x, i) => `<ellipse cx="${x}" cy="30" rx="10" ry="14" fill="${i < 4 ? '#ffcf6b' : 'none'}" stroke="#ffcf6b" stroke-width="2"/>`).join('')),
  sky: svg(120, '<path d="M12 20a12 12 0 0 1 22-6 10 10 0 0 1 16 10H14z" fill="#ffa95e"/><path d="M20 32l-3 9m13-9-3 9m13-9-3 9" stroke="#ffa95e" stroke-width="3"/><path d="M60 30h12m-5-5 5 5-5 5" stroke="#fff3cf" stroke-width="3" fill="none"/>' + STAR(92, 18, 5) + STAR(106, 36, 4) + STAR(86, 42, 3)),
};
const pic = (k, p) => { const e = h('div.gp' + (PIC[k] || k === 'mole' ? '.wide' : '')); if (k === 'mole') { const a = h('span'), b = h('span'); a.innerHTML = MOUSE; b.innerHTML = CAT; e.append(h('div', {}, a, h('b.yes', { text: '○ 押す' })), h('div', {}, b, h('b.no', { text: '× 押さない' }))); } else if (PIC[k]) e.innerHTML = PIC[k]; else e.append(/^c\d$/.test(p) ? art(p, 72) : ['ore', 'parts', 'know'].includes(p) ? icon(p) : h('i', { text: p })); return e; };
export const lines = ([, , a, b]) => h('dl.gl', {}, h('dt', { text: 'すること' }), h('dd', { text: a }), h('dt', { text: '得なこと' }), h('dd', { text: b }));

// 舞台に大きく出す説明(時間のある物は、これを閉じるまで始まらない)
let el = null;
export function guideCard() {
  const s = net.s, g = s?.guide, want = g && !known(g.k) && GUIDES[g.k] ? g.k : g && known(g.k) ? 'wait' : ''; if ((el?._k || '') === want) return;
  el?.remove(); el = null; if (!want) return;
  if (want === 'wait') { if (Object.values(s.players).filter((p) => p.online && !p.idle).length < 2) return; el = h('div.gwait', { role: 'status', text: '仲間が説明を読んでいます…' }); } else {
    const G = GUIDES[want]; el = h('div.guide', { id: 'guide', role: 'dialog', 'aria-label': G[0] }, h('div.gc', {}, h('small', { text: 'はじめて!' }), pic(want, G[1]), h('h2', { text: G[0] }), lines(G), h('button.big.pri', { id: 'guide-ok', onclick: () => { sfx('up'); mark(want); guideCard(); } }, 'わかった'), h('p.note', { text: '読んでいる間、時間は止まっています' }))); sfx('alert');
  }
  el._k = want; document.querySelector('#game')?.append(el);
}
export const dropGuide = () => { el?.remove(); el = null; };
// 画面の中に小さく出す説明(時間のない物)。読み終えたら消える
export function inline(k) { if (known(k) || !GUIDES[k]) return null; const e = h('div.gin', { 'data-g': k }, h('small', { text: `はじめての「${GUIDES[k][0]}」` }), lines(GUIDES[k]), h('button', { onclick: () => { mark(k); sfx('up'); e.remove(); } }, 'わかった')); return e; }
export function allGuides(s) { return Object.entries(GUIDES).filter(([, g]) => g[4](s)).map(([k, g]) => h('details.gd', {}, h('summary', {}, h('span', { text: /^c\d$/.test(g[1]) ? '■' : g[1] }), g[0]), (PIC[k] || k === 'mole') && pic(k, g[1]), lines(g))); }
