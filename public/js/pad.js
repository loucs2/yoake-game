// ゲームコントローラー(SwitchのProコントローラーやJoy-Conなど)。ブラウザのGamepad APIで読み取る
import { $, h, cls, toast } from './ui.js';
import { store } from './net.js';

const KEY = 'yoake.pad';
// 位置で番号が付く端末(下=0、右=1)と、文字で番号が付く端末(A=0、B=1)がある。最初にAを押してもらって見分ける
const POS = { A: 1, B: 0, X: 3, Y: 2, L: 4, R: 5, ZL: 6, ZR: 7, M: 8, P: 9 };
const LAB = { ...POS, A: 0, B: 1, X: 2, Y: 3 };
const ASK = [['A', '「決定」に使うボタン(おすすめはA)'], ['B', '「もどる」に使うボタン(おすすめはB)'], ['X', '「注ぐ」に使うボタン(おすすめはX)'], ['Y', '「特技」に使うボタン(おすすめはY)'], ['L', '「前の画面」に使うボタン(おすすめはL)'], ['R', '「次の画面」に使うボタン(おすすめはR)'], ['P', '「メニュー」に使うボタン(おすすめは+)'], ['M', '「役割」に使うボタン(おすすめは−)'], ['up', 'スティックを「上」にたおす'], ['right', 'スティックを「右」にたおす']];
export const PAD_KEYS = [['A', '掘る・決定(長押しで連続)'], ['B', 'もどる'], ['X', '注ぐ(長押しで連続)'], ['Y', '特技'], ['十字・左スティック', '選ぶ'], ['右スティック', '一覧を上下に動かす'], ['L・R', '画面の切り替え'], ['ZL・ZR', 'いつでも掘る'], ['+', 'メニュー'], ['−', '役割をかえる']];

export const PAD_RAFT = [['A', '投げる・引く・決定(長押しで引き続ける)'], ['B', 'もどる'], ['十字・左スティック', '札やボタンを選ぶ'], ['ZL・ZR', 'いつでも投げる・引く'], ['Y', '図鑑'], ['+', 'メニュー']];

export function startPad(G) { // G: main.js が渡す操作の入口
  const prof = store.get(KEY, {}), asked = new Set();
  let sel = null, back = null, calib = null, last = {}, held = null, dig = 0, dir = null, dirAt = 0, live = 0, lastModal = null, lastFuse = null, wasOn = false;
  const pads = () => { try { return [...(navigator.getGamepads?.() || [])].filter((p) => p && p.connected !== false && p.buttons.length); } catch { return []; } };
  const down = (b) => !!b && (b.pressed || b.value > 0.5);
  const anyDown = (p) => p.buttons.some(down);
  const tilted = (p) => { const m = prof[p.id], ids = m?.up || m?.right ? [m.up, m.right].filter((d) => d && typeof d === 'object').map((d) => d.ax) : [0, 1]; return ids.some((i) => Math.abs(p.axes[i] || 0) > 0.4); };
  const shown = (e) => { if (!e?.isConnected || e.disabled) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };

  // ---- 選んでいる場所(カーソル) ----
  function focus(e) { if (sel === e) return; sel?.classList.remove('padsel'); sel = e || null; if (sel) { sel.classList.add('padsel'); sel.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } cls(document.body, 'padfocus', !!sel); }
  const box = (e) => e.closest('.rcards, .rrow, .rtalk, .rtop, .rtip, .rdish, .modal, .sheet, .panel, .ev, .top, .stop, .talk, .title');
  function cands() {
    const q = (r, s = 'button') => [...r.querySelectorAll(s)].filter(shown);
    const m = $('.modal'); if (m) return q(m);
    if (!$('#game')) return q(document);
    const c = $('.cer:not(.out)'); if (c && q(c).length) return q(c);
    const s = $('#sheet'); if (s?.classList.contains('on') && !s.classList.contains('min')) return q(s);
    const gd = $('#guide'); if (gd) return q(gd);
    const f = $('#ev') ? q($('#ev'), '.fuse, .evb') : []; if (f.length) return f;
    return q($('#game')).filter((e) => !e.closest('.nav, .dock') && e.id !== 'btn-pour' && (!e.classList.contains('hint') || e.classList.contains('go')));
  }
  const first = (r) => { const a = [...r.querySelectorAll('button')].filter(shown); return a.find((e) => e.matches('.row.can, .opt')) || a.find((e) => e.matches('.row')) || a[0]; };
  function start() {
    const c = cands(), t = G.panel(), top = $('.modal') || ($('#sheet.on:not(.min)')) || null;
    if (top) return first(top);
    const iv = $('#inv-go'); if (shown(iv) && c.includes(iv)) return iv; // 誘いや投票の札があれば、まずそこへ
    if (t) { const f = first(t); if (f && c.includes(f)) return f; }
    return c[0];
  }
  function move([dx, dy]) {
    const c = cands(); if (!c.includes(sel)) { focus(start()); return; }
    const a = sel.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    const near = (list) => { let best = null, bs = Infinity; for (const e of list) { if (e === sel) continue; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const along = dx ? (x - ax) * dx : (y - ay) * dy; if (along < 6 || (dx && dx > 0 && r.left < a.right - 6) || (dx < 0 && r.right > a.left + 6) || (dy > 0 && r.top < a.bottom - 6) || (dy < 0 && r.bottom > a.top + 6)) continue;
      const cross = dx ? Math.max(0, r.top - a.bottom, a.top - r.bottom) : Math.max(0, r.left - a.right, a.left - r.right), off = dx ? Math.abs(y - ay) : Math.abs(x - ax), sc = along + cross * 3 + off * 0.3; if (sc < bs) { bs = sc; best = e; } } return best; };
    const b = box(sel), n = near(c.filter((e) => box(e) === b)) || near(c.filter((e) => box(e) !== b));
    if (n) focus(n); else if (dy) scroller()?.scrollBy(0, dy * 90);
  }
  const scroller = () => { const m = $('.modal .mbox') || $('#sheet.on:not(.min)'); return m || (sel && sel.closest('.panel')) || G.panel(); };

  // ---- 押す・離す(指で押した時と同じ動きをさせる) ----
  function press(e) { if (!shown(e)) return; release(); held = e; e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' })); }
  function release() { const e = held; held = null; if (!e) return; e.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0 })); if (shown(e)) e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); }
  const cancel = () => { const e = held; held = null; dig = 0; e?.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true })); };

  function onKey(k, t) {
    if (k === 'A') { if (sel && shown(sel)) { press(sel); return; } if (!$('.modal') && G.ready()) { G.tap(false); dig = t + 420; } return; }
    if (k === 'ZL' || k === 'ZR') { if (!$('.modal') && G.ready()) { G.tap(false); dig = t + 420; } return; }
    if (k === 'B') { if ($('.modal')) { G.close(); return; } const c = $('.cer:not(.out)'); if (c) { c.remove(); return; } if (sel) focus(null); if (G.ready()) G.stage(); return; }
    if (!G.ready()) return;
    if (k === 'P') { if ($('.modal')) G.close(); else G.menu(); return; }
    if ($('.modal')) return;
    if (k === 'X') press($('#btn-pour')); if (k === 'Y') G.skill(); if (k === 'M') G.role();
    if (k === 'L' || k === 'R') { G.turn(k === 'R' ? 1 : -1); focus(null); const p = G.panel(); if (p && !($('#sheet.on:not(.min)'))) focus(first(p)); }
  }

  // ---- ボタンの登録 ----
  const guess = (p) => (/iP(hone|ad|od)|Mac/.test(navigator.userAgent) ? LAB : POS);
  function calibrate(p, full) { asked.add(p.id); cancel(); focus(null); calib = { id: p.id, full, i: 0, map: {}, ready: false, rest: null }; calib.text = h('b'); calib.sub = h('p.note'); G.modal('コントローラー', [calib.text, calib.sub, h('button.big', { id: 'pad-skip', onclick: () => next(null) }, full ? 'このボタンはとばす' : 'あとで決める')]); calib.el = $('.modal'); draw(); }
  function draw() { calib.text.textContent = calib.full ? `${calib.i + 1}/${ASK.length} ${ASK[calib.i][1]}` : '「決定」に使うボタンを、1回押してください'; calib.sub.textContent = calib.full ? 'コントローラーのボタンを押すと、次に進みます。' : 'おすすめはAです。機種によってボタンの番号が違うため、最初に1回だけ確かめます。'; }
  function next(v) { // v: {b:番号} か {ax, sign} か null
    const c = calib; if (!c) return;
    if (!c.full) { if (!v) { finish(guess()); return; } const p = pads().find((x) => x.id === c.id); if (p?.mapping === 'standard' && v.b === 1) { finish(POS); return; } if (p?.mapping === 'standard' && v.b === 0) { finish(LAB); return; } c.full = true; $('#pad-skip').textContent = 'このボタンはとばす'; }
    if (v) c.map[ASK[c.i][0]] = v.ax === undefined ? v.b : v; c.i++; c.ready = false; c.rest = null;
    if (c.i >= ASK.length) finish(c.map); else draw();
  }
  function finish(map) { const c = calib; calib = null; prof[c.id] = map; store.set(KEY, prof); G.close(); last = {}; wait = true; toast('コントローラーで遊べます。+でメニュー'); }
  let wait = false; // 登録に使ったボタンを離すまで、操作として扱わない
  function calibTick(list) {
    const c = calib; if (!c.el.isConnected) { calib = null; wait = true; return; }
    const p = list.find((x) => x.id === c.id); if (!p) return; const dirStep = c.full && c.i >= 8;
    if (!c.ready) { if (!anyDown(p) && p.axes.slice(0, 4).every((v) => Math.abs(v) < 0.4)) { c.ready = true; } return; }
    const b = p.buttons.findIndex(down); if (b >= 0) { next({ b }); return; }
    if (dirStep) { const ax = p.axes.slice(0, 4).findIndex((v) => Math.abs(v) > 0.7); if (ax >= 0) next({ ax, sign: Math.sign(p.axes[ax]) }); }
  }

  // ---- 読み取り ----
  function read(list) { // つながっている全部を合わせて1つとして扱う(左右のJoy-Conが別々に見える端末のため)
    const st = {}, v = [0, 0]; let sc = 0;
    for (const p of list) {
      const m = prof[p.id] || guess(), used = new Set(Object.values(m).filter((x) => typeof x === 'number'));
      for (const k in m) if (typeof m[k] === 'number' && k !== 'up' && k !== 'right' && down(p.buttons[m[k]])) st[k] = 1;
      const ax = (i) => (Math.abs(p.axes[i] || 0) > 0.5 ? Math.sign(p.axes[i]) : 0), pick = (d, i) => (d && typeof d === 'object' ? ax(d.ax) * d.sign : ax(i));
      v[0] += m.right ? pick(m.right, 0) : ax(0); v[1] += m.up ? -pick(m.up, 1) : ax(1);
      for (const [i, x, y] of [[12, 0, -1], [13, 0, 1], [14, -1, 0], [15, 1, 0]]) if (!used.has(i) && down(p.buttons[i])) { v[0] += x; v[1] += y; }
      if (!m.up && Math.abs(p.axes[3] || 0) > 0.25) sc = p.axes[3];
    }
    return { st, d: v[1] ? [0, Math.sign(v[1])] : v[0] ? [Math.sign(v[0]), 0] : null, sc };
  }
  function tick() {
    const list = pads(), t = performance.now(), on = list.length > 0;
    if (on !== wasOn) { wasOn = on; cls(document.body, 'pad', on); if (!on) { cancel(); focus(null); last = {}; dir = null; toast('コントローラーが切れました'); } G.changed?.(); }
    if (!on) return;
    if (calib) { calibTick(list); return; }
    if (wait) { if (list.some((p) => anyDown(p) || tilted(p))) return; wait = false; }
    const fresh = list.find((p) => !prof[p.id] && !asked.has(p.id)); if (fresh && !$('.modal')) { calibrate(fresh, false); return; }
    // 画面が変わった時のカーソルの引っ越し
    const m = $('.modal'); if (m !== lastModal) { if (m) { back ??= sel; focus(m.querySelector('.rolebtn.on') || first(m)); } else { focus(back && shown(back) ? back : null); back = null; } lastModal = m; }
    const gd = $('#guide-ok'); if (gd && sel !== gd) focus(gd);
    const fu = $('#ev:not(.pre) .evb') || ($('#ev .fuse:not(:disabled)') && $('#ev .fuse')); if (fu !== lastFuse) { lastFuse = fu; if (fu) focus($('#ev .fuse.' + G.myRole()) || fu); }
    if (sel && !shown(sel)) focus(null);
    const { st, d, sc } = read(list);
    for (const k in st) if (!last[k]) onKey(k, t);
    if (last.A && !st.A && held !== $('#btn-pour')) release(); if (last.X && !st.X && held === $('#btn-pour')) release();
    if (!st.A && !st.ZL && !st.ZR) dig = 0; else if (dig && t >= dig) { G.tap(true); dig = t + 240; }
    last = st;
    const key = d && d.join(); if (key !== dir) { dir = key; if (d) { move(d); dirAt = t + 340; } } else if (d && t >= dirAt) { move(d); dirAt = t + 110; }
    if (sc) scroller()?.scrollBy(0, sc * 14);
  }
  const loop = () => { live = 0; if (document.visibilityState !== 'visible') { cancel(); last = {}; return; } tick(); if (wasOn) live = requestAnimationFrame(loop); };
  const wake = () => { if (!live) loop(); };
  addEventListener('gamepadconnected', wake); addEventListener('gamepaddisconnected', wake); setInterval(wake, 500); // 接続の知らせが来ないブラウザもあるため、時々見に行く

  return {
    status() { const l = pads(); if (l.length) return `つながっています: ${l.map((p) => p.id.replace(/\s*\(.*$/, '') || 'コントローラー').join('、')}`; if ((!navigator.getGamepads && !navigator.brave) || (/Firefox|FxiOS/.test(navigator.userAgent) && !isSecureContext)) return 'このブラウザでは使えません。Chrome・Brave・Safariのどれかで開いてください。'; if (navigator.brave) return 'まだ見つかりません。Bluetoothでつないで、どれかボタンを押してください。反応しない時は、アドレス欄のライオンの印を押してShields(追跡防止)をオフにし、ページを開き直してください。'; return 'まだ見つかりません。端末のBluetooth設定でつないでから、この画面でどれかボタンを押してください。'; },
    connected: () => pads().length > 0,
    redo() { const p = pads()[0]; if (p) { calibrate(p, true); wait = false; } },
  };
}
