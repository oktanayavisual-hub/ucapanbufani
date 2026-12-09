/* =====================================================================
   JEJAK KASIH — MOSAIK FOTO
   Ratusan foto kegiatan terbang lalu tersusun menjadi satu potret.
   Hanya memakai operasi menggambar canvas (tanpa membaca piksel),
   sehingga tetap berjalan saat index.html dibuka langsung (file://).
   ===================================================================== */
(function () {
  'use strict';

  function rngSeed(a) { // mulberry32
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const lerp = (a, b, t) => a + (b - a) * t;

  class JKMosaik {
    /* gambarKegiatan: array {im: HTMLImageElement, l: kecerahan 0-255 | null}, potret: HTMLImageElement
       opsi.peta: (opsional) kecerahan potret per kotak, dihitung oleh editor -> foto dicocokkan per kotak */
    constructor(gambarKegiatan, potret, opsi) {
      this.o = Object.assign({ kolom: 36, baris: 45, kekuatanWarna: 0.58 }, opsi || {});
      this.W = 1920; this.H = 1080;
      this.terang = gambarKegiatan.map(g => g.l);
      this.siapkanAtlas(gambarKegiatan.map(g => g.im));
      this.siapkanPotret(potret);
      this.siapkanKotak();
    }

    siapkanAtlas(imgs) {
      const S = 128, n = Math.max(1, imgs.length), per = Math.ceil(Math.sqrt(n));
      const c = document.createElement('canvas'); c.width = c.height = per * S;
      const g = c.getContext('2d');
      imgs.forEach((im, i) => {
        const x = (i % per) * S, y = Math.floor(i / per) * S;
        const s = Math.min(im.naturalWidth, im.naturalHeight);
        const sx = (im.naturalWidth - s) / 2, sy = (im.naturalHeight - s) / 2;
        try { g.drawImage(im, sx, sy, s, s, x, y, S, S); } catch (e) { g.fillStyle = '#7a6655'; g.fillRect(x, y, S, S); }
      });
      if (!imgs.length) { g.fillStyle = '#7a6655'; g.fillRect(0, 0, S, S); }
      this.atlas = c; this.S = S; this.per = per; this.nGambar = n;
    }

    siapkanPotret(im) {
      const { kolom, baris } = this.o;
      const kecil = document.createElement('canvas'); kecil.width = kolom; kecil.height = baris;
      const halus = document.createElement('canvas'); halus.width = kolom * 8; halus.height = baris * 8;
      const rasio = kolom / baris;
      let sw = im.naturalWidth, sh = im.naturalHeight, sx = 0, sy = 0;
      if (sw / sh > rasio) { const w = sh * rasio; sx = (sw - w) / 2; sw = w; } else { const h = sw / rasio; sy = (sh - h) / 2; sh = h; }
      // turunkan bertahap agar rata-rata warna per kotak lebih akurat
      halus.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, halus.width, halus.height);
      const g = kecil.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.drawImage(halus, 0, 0, kolom, baris);
      this.potretKecil = kecil; this.potretHalus = halus;
    }

    pilihGambar(k, b, r) {
      const peta = this.o.peta, n = this.nGambar, L = this.terang;
      const cocok = Array.isArray(peta) && peta.length === this.o.kolom * this.o.baris && L.length === n && L.every(x => x != null);
      if (!cocok) return Math.floor(r() * n);
      const target = peta[b * this.o.kolom + k];
      let terbaik = 0, skor = 1e9;
      for (let c = 0; c < 10; c++) {          // pilih yang paling mirip dari 10 kandidat acak (agar tidak berulang pola)
        const i = Math.floor(r() * n), d = Math.abs(L[i] - target) + (i === this._akhir ? 40 : 0);
        if (d < skor) { skor = d; terbaik = i; }
      }
      this._akhir = terbaik;
      return terbaik;
    }

    siapkanKotak() {
      const { kolom, baris } = this.o, r = rngSeed(2027);
      const tinggi = 940, sel = tinggi / baris, lebar = sel * kolom;
      this.sel = sel;
      this.x0 = this.W - 150 - lebar; this.y0 = (this.H - tinggi) / 2;
      this.cx = this.x0 + lebar / 2; this.cy = this.y0 + tinggi / 2;
      this.lebar = lebar; this.tinggi = tinggi;
      const maks = Math.hypot(lebar / 2, tinggi / 2);
      this.kotak = [];
      for (let b = 0; b < baris; b++) for (let k = 0; k < kolom; k++) {
        const tx = this.x0 + k * sel, ty = this.y0 + b * sel;
        const d = Math.hypot(tx + sel / 2 - this.cx, ty + sel / 2 - this.cy) / maks;
        const sudut = r() * Math.PI * 2, jari = 380 + r() * 900;
        const pahlawan = r() < 0.06; // sebagian kecil foto melayang sejak awal
        this.kotak.push({
          k, b, tx, ty, img: this.pilihGambar(k, b, r),
          sx: this.cx + Math.cos(sudut) * jari * 1.35, sy: this.cy + Math.sin(sudut) * jari * 0.8,
          rot: (r() - .5) * 0.7, ukuran: pahlawan ? 110 + r() * 70 : 46 + r() * 40,
          mulai: 5 + d * 10 + r() * 2.6, lama: 2.2 + r() * 0.8,
          fase: r() * 6.28, pahlawan
        });
      }
      this.kotak.sort((a, b) => b.mulai - a.mulai); // yang terbang terakhir digambar dulu
      this.jumlah = this.kotak.length;
    }

    /* gambar satu bingkai pada detik t */
    render(ctx, t, skala) {
      const W = this.W, H = this.H, sel = this.sel, S = this.S, per = this.per, kuat = this.o.kekuatanWarna;
      ctx.setTransform(skala, 0, 0, skala, 0, 0);
      ctx.fillStyle = '#1B1612'; ctx.fillRect(0, 0, W, H);
      // kamera: mulai dekat, perlahan mundur memperlihatkan wajah utuh
      const cam = lerp(1.55, 1.0, easeInOut(clamp((t - 3) / 20, 0, 1))) * lerp(1, 0.975, clamp((t - 24) / 20, 0, 1));
      const cx = this.cx, cy = this.cy;
      ctx.setTransform(skala * cam, 0, 0, skala * cam, skala * (cx - cx * cam), skala * (cy - cy * cam));

      const mendarat = [], terbang = [];
      for (const q of this.kotak) {
        const p = (t - q.mulai) / q.lama;
        if (p >= 1) mendarat.push(q); else terbang.push([q, p]);
      }
      // 1) kotak yang sudah mendarat: foto
      ctx.imageSmoothingEnabled = true;
      for (const q of mendarat) {
        const ax = (q.img % per) * S, ay = Math.floor(q.img / per) * S;
        ctx.drawImage(this.atlas, ax, ay, S, S, q.tx, q.ty, sel - 1, sel - 1);
      }
      // 2) lapisan warna potret per kotak
      ctx.imageSmoothingEnabled = false;
      for (const q of mendarat) {
        const a = kuat * smooth(0, 2.4, t - q.mulai - q.lama);
        if (a <= 0.001) continue;
        ctx.globalAlpha = a;
        ctx.drawImage(this.potretKecil, q.k, q.b, 1, 1, q.tx, q.ty, sel - 1, sel - 1);
      }
      // 3) potret lembut di atas semuanya (memperjelas wajah di akhir)
      const lembut = (this.o.lembut ?? 0.3) * smooth(18, 26, t);
      if (lembut > 0) {
        ctx.imageSmoothingEnabled = true; ctx.globalAlpha = lembut;
        ctx.drawImage(this.potretHalus, this.x0, this.y0, this.lebar, this.tinggi);
      }
      ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true;
      // 4) foto yang masih melayang / terbang
      for (const [q, p] of terbang) {
        let x, y, s, rot, a;
        const dx = Math.sin(t * 0.35 + q.fase) * 22, dy = Math.cos(t * 0.3 + q.fase) * 16;
        if (p < 0) { // melayang menunggu giliran
          const muncul = q.pahlawan ? smooth(0.3, 2.8, t) : smooth(-1.4, -0.2, t - q.mulai);
          if (muncul <= 0) continue;
          x = q.sx + dx; y = q.sy + dy; s = q.ukuran; rot = q.rot + Math.sin(t * .2 + q.fase) * .05;
          a = muncul * (q.pahlawan ? 0.92 : 0.8);
        } else {
          const e = easeInOut(p);
          x = lerp(q.sx + dx, q.tx + sel / 2, e); y = lerp(q.sy + dy, q.ty + sel / 2, e);
          s = lerp(q.ukuran, sel - 1, e); rot = lerp(q.rot, 0, e); a = 1;
          x -= s / 2; y -= s / 2; x += s / 2; y += s / 2; // pusat
        }
        const ax = (q.img % per) * S, ay = Math.floor(q.img / per) * S;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(x, y); ctx.rotate(rot);
        if (p < 0 && q.pahlawan) { ctx.fillStyle = '#F1E7D8'; ctx.fillRect(-s / 2 - 4, -s / 2 - 4, s + 8, s + 8); }
        ctx.drawImage(this.atlas, ax, ay, S, S, -s / 2, -s / 2, s, s);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
  }
  window.JKMosaik = JKMosaik;
})();
