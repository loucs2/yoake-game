// 部屋の保存と読み込み。1部屋=1ファイル
import fs from 'node:fs';
import path from 'node:path';

export class Store {
  constructor(dir) { this.dir = path.join(dir, 'rooms'); fs.mkdirSync(this.dir, { recursive: true }); }
  file(id) { return path.join(this.dir, id + '.json'); }
  save(id, text) {
    const f = this.file(id), tmp = f + '.tmp';
    const fd = fs.openSync(tmp, 'w');
    try { fs.writeSync(fd, text); try { fs.fsyncSync(fd); } catch { /* 対応していないディスクもある */ } } finally { fs.closeSync(fd); }
    try { if (fs.existsSync(f)) fs.copyFileSync(f, f + '.bak'); } catch { /* 予備が作れなくても本体は保存する */ }
    // Windowsではウイルス対策ソフトなどがファイルを一瞬つかんでいることがあるので、少し待って試し直す
    for (let i = 0; ; i++) {
      try { fs.renameSync(tmp, f); return; } catch (e) {
        if (i >= 5) { fs.copyFileSync(tmp, f); fs.rmSync(tmp, { force: true }); return; }
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20 * (i + 1));
      }
    }
  }
  loadAll(parse) {
    const out = [];
    const ids = new Set(fs.readdirSync(this.dir).map((n) => /^([a-f0-9]+)\.json(?:\.bak)?$/.exec(n)?.[1]).filter(Boolean));
    for (const id of ids) {
      let ok = null;
      for (const f of [this.file(id), this.file(id) + '.bak']) {
        try { ok = parse(fs.readFileSync(f, 'utf8')); break; } catch (e) { if (e.code !== 'ENOENT') console.warn(`[保存] ${path.basename(f)} を読めませんでした: ${e.message}`); }
      }
      if (ok) out.push(ok);
      else try { fs.renameSync(this.file(id), this.file(id) + '.broken'); } catch { /* 何もしない */ }
    }
    return out;
  }
}
