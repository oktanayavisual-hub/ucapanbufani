/* =====================================================================
   JEJAK KASIH — MESIN TAYANGAN  (Tahap 2B)
   Membangun adegan dari JK_DATA, menjalankan perpindahan (crossfade),
   jeda/lanjut, musik per babak, video ucapan, dan kontrol operator.
   Isi tayangan diubah lewat editor.html (atau langsung di data.js).
   ===================================================================== */
(function () {
  'use strict';
  const D = window.JK_DATA, PETA = window.JK_PETA;
  const PRATINJAU = window.JK_PRATINJAU || null;     // diisi oleh editor (mode pratinjau)
  const S = D.pengaturan || {};
  const UK = Object.assign({ judulLogo: 180, judulLabel: 42, judulBesar: 85, judulSub: 46, judulCatatan: 30, babJudul: 46, babIsi: 32, babTempat: 19 }, S.ukuran || {});   // ukuran huruf (px, layar 1920x1080)
  const CF = S.crossfade ?? 1.8, DUR = Object.assign({ pembuka: 16, judul: 12, singgah: 7, singgahSingkat: 2.4, bersama: 22, mosaik: 38, penutup: 22 }, S.durasi || {});
  const $ = s => document.querySelector(s);
  const stage = $('#stage');
  document.title = `${D.judul?.judul || 'Jejak Kasih'} — Tayangan`;
  if (PRATINJAU) document.body.classList.add('mode-pratinjau');

  /* ------------------------------------------------------------ util */
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = t => 1 - Math.pow(1 - t, 3);
  const daftar = v => Array.isArray(v) ? v.filter(Boolean) : (v ? [v] : []);
  const fileFoto = f => typeof f === 'string' ? f : f?.file;
  const adalahVideo = (src, jenis) => jenis === 'video' || /\.(mp4|webm|mov|m4v|ogv)$/i.test(src || '');
  function anim(node, frames, dur, delay = 0, easing = 'cubic-bezier(.33,0,.2,1)') {
    return node.animate(frames, { duration: dur * 1000, delay: delay * 1000, easing, fill: 'both' });
  }
  const munculkan = (node, delay, dur = 1.4, naik = 18) => node &&
    anim(node, [{ opacity: 0, transform: `translateY(${naik}px)` }, { opacity: 1, transform: 'none' }], dur, delay);
  function kataDemiKata(node, mulai, jeda, dur = 1.1, naik = 14) {
    if (!node) return mulai;
    const anak = [...node.childNodes]; node.textContent = '';
    let i = 0;
    anak.forEach(n => {
      if (n.nodeType !== 3) { node.appendChild(n); return; }
      n.textContent.split(/(\s+)/).forEach(k => {
        if (!k) return;
        if (/^\s+$/.test(k)) { node.appendChild(document.createTextNode(k)); return; }
        const s = el('span', 'kata'); s.textContent = k; node.appendChild(s);
        anim(s, [{ opacity: 0, transform: `translateY(${naik}px)`, filter: 'blur(4px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], dur, mulai + i * jeda);
        i++;
      });
    });
    return mulai + i * jeda + dur;
  }
  const baris = arr => daftar(arr).map(esc).join('<br>');
  function kemajuan(aktif, total) {
    const k = el('div', 'kemajuan');
    for (let i = 0; i < total; i++) k.appendChild(el('i', i <= aktif ? 'on' : ''));
    return k;
  }

  /* ------------------------------------------------------------ skala panggung */
  let skalaLayar = 1;
  function sesuaikan() {
    skalaLayar = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = `translate(-50%,-50%) scale(${skalaLayar})`;
  }
  addEventListener('resize', sesuaikan); sesuaikan();

  /* ------------------------------------------------------------ pramuat gambar */
  const cache = {};
  function muat(src) {
    if (!src) return Promise.resolve(null);
    if (cache[src]) return cache[src];
    cache[src] = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
    return cache[src];
  }

  /* ------------------------------------------------------------ musik per babak */
  const BABAK = ['Pembuka', 'Judul', 'Perjalanan', 'Bersama', 'Mosaik', 'Ucapan', 'Penutup'];
  const KUNCI = ['pembuka', 'judul', 'perjalanan', 'bersama', 'mosaik', 'ucapan', 'penutup'];
  const M = Object.assign({ volume: 0.7, redamSaatVideo: 0.12, pudar: 3, lagu: {} }, D.musik || {});
  if (!D.musik && S.musik) M.lagu = { pembuka: S.musik };          // kompatibel dengan data lama
  const musik = {
    a: [new Audio(), new Audio()], aktif: -1, src: '', vol: [0, 0], target: [0, 0], izin: !PRATINJAU || PRATINJAU.musik,
    gagal: {}, akhir: 1,
    untukBabak(b) { for (let k = b; k >= 1; k--) { const v = M.lagu[KUNCI[k - 1]]; if (v) return v === '-' ? '' : v; } return ''; },
    ganti(src) {
      if (src === this.src) return;
      this.src = src;
      if (this.aktif >= 0) this.target[this.aktif] = 0;
      if (!src || this.gagal[src]) { this.aktif = -1; return; }
      const i = this.aktif === 0 ? 1 : 0, au = this.a[i];
      au.loop = true; au.src = src; au.volume = 0; this.vol[i] = 0; this.target[i] = 1;
      au.onerror = () => { this.gagal[src] = true; };
      this.aktif = i;
      if (jalan && this.izin) au.play().catch(() => { });
    },
    main() { if (this.aktif >= 0 && this.izin) this.a[this.aktif].play().catch(() => { }); },
    jeda() { this.a.forEach(a => a.pause()); },
    detak(dt) {
      const vid = [...stage.querySelectorAll('video')].some(v => !v.paused && !v.muted && v.volume > 0);
      const redam = vid ? M.redamSaatVideo : 1;
      this.a.forEach((au, i) => {
        const laju = dt / Math.max(0.2, M.pudar);
        this.vol[i] += clamp(this.target[i] - this.vol[i], -laju, laju);
        au.volume = clamp(this.vol[i] * M.volume * redam * this.akhir, 0, 1);
        if (this.vol[i] <= 0.001 && i !== this.aktif && !au.paused) au.pause();
      });
    }
  };

  /* ------------------------------------------------------------ perjalanan: peta + sosok berjalan
     Satu adegan utuh. Sosok (wajah dari foto potret) berjalan dari titik ke titik,
     berhenti, melompat gembira, lalu kartu keterangan bab muncul; kemudian jalan lagi.
     Semua gerak dihitung dari waktu adegan t, jadi bisa dijeda dan dilompati. */
  const proyeksi = (lat, lon) => [(lon - PETA.lon0) * PETA.k, (PETA.lat0 - lat) * PETA.k];
  const adaKoord = t => !!t && [t.lat, t.lon].every(v => v !== null && v !== undefined && v !== '' && isFinite(+v));
  function titikKendali(a, b) {
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L, ny = dx / L, lift = Math.min(160, L * 0.2), sgn = ny > 0 ? -1 : 1;
    return [mx + nx * lift * sgn, my + ny * lift * sgn];
  }
  const bez = (a, c, b, u) => [(1 - u) * (1 - u) * a[0] + 2 * (1 - u) * u * c[0] + u * u * b[0], (1 - u) * (1 - u) * a[1] + 2 * (1 - u) * u * c[1] + u * u * b[1]];
  const halus = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  const pantul = u => { const c = 1.9; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };   // muncul sedikit memantul
  const lerp = (a, b, u) => a + (b - a) * u;
  let gambarPotret = null, gambarJudul = null;                      // diisi setelah foto dimuat
  const WAJAH = Object.assign({ x: 0.5, y: 0.38, ukuran: 0.52 }, D.judul?.wajah || {});

  function susunPerjalanan() {
    const stop = [];
    D.bab.forEach((b, bi) => {
      const ts = daftar(b.titik), nyata = ts.filter(adaKoord);
      if (!nyata.length) stop.push({ bab: bi, utama: true, titik: null });
      else nyata.forEach((p, k) => stop.push({ bab: bi, utama: k === 0, titik: p }));
    });
    if (!stop.length) return null;
    const pertama = stop.find(s => s.titik);
    let pos = pertama ? proyeksi(+pertama.titik.lat, +pertama.titik.lon) : [880, 420];
    if (pertama && !stop[0].titik) pos = [pos[0] - 0.9 * PETA.k, pos[1] + 0.05 * PETA.k];   // lokasi awal belum diketahui: mulai dari arah barat
    let t = 2.2;
    stop.forEach((s, i) => {
      s.xy = s.titik ? proyeksi(+s.titik.lat, +s.titik.lon) : pos;
      s.dari = pos; s.L = Math.hypot(s.xy[0] - pos[0], s.xy[1] - pos[1]);
      s.k = i > 0 && s.L > 2 ? titikKendali(pos, s.xy) : null;
      s.lamaJalan = s.k ? clamp(1.2 + s.L / 230, 1.8, 5.2) : 0;
      s.arah = Math.sign(s.xy[0] - pos[0]) || 1;
      s.mulaiJalan = t; t += s.lamaJalan; s.tiba = t;
      s.akhir = i === stop.length - 1;
      const nFoto = daftar(D.bab[s.bab].foto).length;
      t += s.utama ? DUR.singgah + Math.max(0, nFoto - 1) * 3 : DUR.singgahSingkat;
      if (s.akhir) t += 2.5;
      s.pergi = t; pos = s.xy;
      if (s.k) {                                  // tabel panjang lintasan agar langkah merata
        s.lut = [0]; let prev = s.dari, acc = 0;
        for (let j = 1; j <= 40; j++) { const q = bez(s.dari, s.k, s.xy, j / 40); acc += Math.hypot(q[0] - prev[0], q[1] - prev[1]); s.lut.push(acc); prev = q; }
        s.panjang = acc; s.langkah = Math.max(3, Math.round(s.lamaJalan * 1.9));
      }
    });
    const kartu = D.bab.map((b, bi) => {
      const sb = stop.filter(s => s.bab === bi);
      return { masuk: sb[0].tiba + (sb[0].lamaJalan ? 0.35 : (sb[0] === stop[0] ? 0.5 : 0.9)), keluar: bi === D.bab.length - 1 ? Infinity : sb[sb.length - 1].pergi };
    });
    return { stop, kartu, total: t + 0.4 };
  }

  function adeganPerjalanan() {
    const R = susunPerjalanan(); if (!R) return null;
    const { stop, kartu, total } = R;
    const JANGKAR = [1230, 660], ZB = 2.1, ZAKHIR = 2.9;
    const ts = stop.map(s => s.xy).concat([stop[0].dari]);
    const xs = ts.map(p => p[0]), ys = ts.map(p => p[1]);
    const PUSAT = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const ZUMUM = clamp(Math.min(1500 / (Math.max(...xs) - Math.min(...xs) + 200), 800 / (Math.max(...ys) - Math.min(...ys) + 200)), 0.8, 1.6);

    function keadaan(t) {
      for (let i = stop.length - 1; i >= 0; i--) {
        const s = stop[i];
        if (t < s.mulaiJalan && i > 0) continue;
        if (s.k && t >= s.mulaiJalan && t < s.tiba) {
          const p = halus((t - s.mulaiJalan) / s.lamaJalan), d = p * s.panjang;
          let j = 1; while (j < 40 && s.lut[j] < d) j++;
          const u = (j - 1 + (d - s.lut[j - 1]) / Math.max(1e-6, s.lut[j] - s.lut[j - 1])) / 40;
          return { i, xy: bez(s.dari, s.k, s.xy, clamp(u, 0, 1)), jalan: true, p, fase: p * s.langkah * Math.PI * 2 };
        }
        return { i, xy: t < s.mulaiJalan ? s.dari : s.xy, jalan: false };
      }
    }
    function kamera(t, k) {
      let z = ZB;
      const s = stop[k.i], akhir = stop[stop.length - 1];
      if (k.jalan) z = ZB / (1 + 0.85 * Math.sin(Math.PI * k.p) * clamp(s.L / 420, 0, 1));
      z = lerp(z, ZAKHIR, halus(clamp((t - akhir.tiba - 1.2) / 3.2, 0, 1)));
      const ui = halus(clamp((t - 0.1) / 2.4, 0, 1));
      const ax = lerp(960, JANGKAR[0], ui), ay = lerp(540, JANGKAR[1], ui);
      const cx = lerp(PUSAT[0], k.xy[0], ui), cy = lerp(PUSAT[1], k.xy[1], ui);
      z = lerp(ZUMUM, z, ui);
      return { z, tx: ax - cx * z, ty: ay - cy * z };
    }

    const sc = {
      id: 'perjalanan', babak: 3, nama: 'Perjalanan', dur: total,
      waktuBab(bi, akhir) { const s = stop.find(x => x.bab === bi); if (!s) return 0; return akhir ? s.tiba + 3.5 : Math.max(0, s.mulaiJalan - 0.4); },
      lompat(arah, t) {
        let kini = 0; stop.forEach((s, i) => { if (t >= s.mulaiJalan - 0.05) kini = i; });
        if (arah > 0) return kini + 1 < stop.length ? stop[kini + 1].mulaiJalan : null;
        if (t - stop[kini].mulaiJalan > 1.5) return stop[kini].mulaiJalan;
        return kini > 0 ? stop[kini - 1].mulaiJalan : null;
      },
      bangun() {
        const a = el('div', 'adegan terang perjalanan'), P = PETA.provinsi;
        let svg = `<svg class="pj-peta" width="1920" height="1080" viewBox="0 0 1920 1080" xmlns="http://www.w3.org/2000/svg"><g class="kamera">
          <g class="pj-darat"><path d="${P.jateng}${P.diy}" fill="#E7DDCC" stroke="#CDBEA6" opacity=".6"/><path d="${P.bali}" fill="#E7DDCC" stroke="#CDBEA6" opacity=".6"/>
          <path d="${P.jatim}" fill="#DCCDB5" stroke="#C6B396"/></g><g class="pj-rencana" fill="none" stroke="#B3A089" stroke-linecap="round" opacity=".7">`;
        stop.forEach(s => { if (s.k) svg += `<path d="M${s.dari[0].toFixed(1)},${s.dari[1].toFixed(1)} Q${s.k[0].toFixed(1)},${s.k[1].toFixed(1)} ${s.xy[0].toFixed(1)},${s.xy[1].toFixed(1)}"/>`; });
        svg += `</g><g class="pj-jejak" fill="none" stroke="#8A5A35" stroke-linecap="round">`;
        stop.forEach(s => { if (s.k) svg += `<path d="M${s.dari[0].toFixed(1)},${s.dari[1].toFixed(1)} Q${s.k[0].toFixed(1)},${s.k[1].toFixed(1)} ${s.xy[0].toFixed(1)},${s.xy[1].toFixed(1)}"/>`; });
        svg += `</g><g class="pj-titik">`;
        stop.forEach(s => {
          if (!s.titik) return;
          const pos = { kiri: [-24, 9, 'end'], kanan: [24, 9, 'start'], atas: [0, -30, 'middle'], bawah: [0, 52, 'middle'] }[s.titik.label || 'kanan'] || [24, 9, 'start'];
          svg += `<g><circle class="cincin" r="30" fill="none" stroke="#8A5A35" stroke-width="2"/><circle class="inti" r="8"/>
            <text x="${pos[0]}" y="${pos[1]}" text-anchor="${pos[2]}" font-family="DM Sans" fill="#2B211A">${esc(s.titik.nama)}${s.titik.perkiraan ? '*' : ''}</text></g>`;
        });
        a.innerHTML = svg + '</g></g></svg><div class="pj-latar"></div>';

        // kartu keterangan per bab
        D.bab.forEach((b, bi) => {
          const foto = daftar(b.foto), besar = String(b.besar || '');
          const k = el('div', 'pj-kartu');
          k.innerHTML = `${foto.length ? `<div class="pj-foto">${foto.map(f => `<img src="${esc(f)}" alt="">`).join('')}${b.fotoContoh ? '<div class="foto-contoh">Foto contoh</div>' : ''}</div>` : ''}
            <div class="label">${esc(b.label)}${b.menyusul ? '<span class="menyusul">DATA MENYUSUL</span>' : ''}</div>
            ${besar ? `<div class="pj-besar" style="font-size:${Math.min(108, Math.round(1150 / Math.max(1, besar.length)))}px">${esc(besar)}</div>` : ''}
            ${daftar(b.judul).length ? `<div class="pj-judul" style="font-size:${UK.babJudul}px">${baris(b.judul)}</div>` : ''}
            ${b.isi ? `<div class="pj-isi" style="font-size:${UK.babIsi}px">${esc(b.isi)}</div>` : ''}
            ${b.tempat ? `<div class="pj-tempat" style="font-size:${UK.babTempat}px">${esc(b.tempat)}</div>` : ''}`;
          a.appendChild(k);
        });

        // sosok berjalan (koordinat gambar 200 x 300, kaki di 100,288)
        const im = gambarPotret, W = im ? im.naturalWidth : 800, H = im ? im.naturalHeight : 1000;
        const r = 66, cx = 100, cy = 72, sk = (2 * r) / (WAJAH.ukuran * W);
        const ix = cx - WAJAH.x * W * sk, iy = cy - WAJAH.y * H * sk;
        const p = el('div', 'pejalan');
        p.innerHTML = `<svg width="200" height="300" viewBox="0 0 200 300" xmlns="http://www.w3.org/2000/svg">
          <defs><clipPath id="pjKepala"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath></defs>
          <ellipse class="bayang" cx="0" cy="0" rx="46" ry="9" fill="#2B211A" opacity=".22"/>
          <g class="tubuh">
            <g class="kaki kaki-kiri"><line x1="90" y1="236" x2="90" y2="278" stroke="#2B211A" stroke-width="11" stroke-linecap="round"/><ellipse cx="87" cy="282" rx="11" ry="6" fill="#1B1612"/></g>
            <g class="kaki kaki-kanan"><line x1="110" y1="236" x2="110" y2="278" stroke="#2B211A" stroke-width="11" stroke-linecap="round"/><ellipse cx="113" cy="282" rx="11" ry="6" fill="#1B1612"/></g>
            <!-- jubah putih dengan panel hitam di sisi, kerah hitam bertab putih, kancing, stola putih bersalib -->
            <path d="M75 140 Q100 128 125 140 L140 248 Q100 258 60 248 Z" fill="#F5F1E8" stroke="#BFB2A0" stroke-width="2"/>
            <path d="M75 140 Q80 137 86 138 L80 252 Q69 251 60 248 Z" fill="#1E1915"/>
            <path d="M125 140 Q120 137 114 138 L120 252 Q131 251 140 248 Z" fill="#1E1915"/>
            <g fill="#E4DCCF" stroke="#B9AD9B" stroke-width=".8"><circle cx="100" cy="166" r="2.3"/><circle cx="100" cy="184" r="2.3"/><circle cx="100" cy="202" r="2.3"/><circle cx="100" cy="220" r="2.3"/><circle cx="100" cy="238" r="2.3"/></g>
            <path d="M84 141 L97 141 L95 247 L80 246 Z" fill="#FCFBF7" stroke="#CFC5B6" stroke-width="1.2"/>
            <path d="M103 141 L116 141 L120 246 L105 247 Z" fill="#FCFBF7" stroke="#CFC5B6" stroke-width="1.2"/>
            <g stroke-linecap="round">
              <line x1="90" y1="152" x2="88.6" y2="214" stroke="#E2A72E" stroke-width="4.2"/><line x1="90" y1="152" x2="88.6" y2="214" stroke="#C23A2B" stroke-width="1.8"/>
              <line x1="84.5" y1="162" x2="95" y2="162" stroke="#E2A72E" stroke-width="4"/><line x1="85" y1="162" x2="94.5" y2="162" stroke="#C23A2B" stroke-width="1.6"/>
              <path d="M84 202 L94 222 M94 202 L84 222" stroke="#2F8F4E" stroke-width="2.2" fill="none"/>
              <path d="M89 224 L89 194 Q96 194 96 199.5 Q96 205 89 205" stroke="#E2B23A" stroke-width="2.4" fill="none"/>
              <line x1="111" y1="172" x2="112.6" y2="238" stroke="#E2A72E" stroke-width="4.2"/><line x1="111" y1="172" x2="112.6" y2="238" stroke="#C23A2B" stroke-width="1.8"/>
              <line x1="106" y1="182" x2="117" y2="182" stroke="#E2A72E" stroke-width="4"/><line x1="106.5" y1="182" x2="116.5" y2="182" stroke="#C23A2B" stroke-width="1.6"/>
            </g>
            <path d="M86 142 Q100 150 114 142 L115 151 Q100 159 85 151 Z" fill="#1E1915"/>
            <rect x="96.5" y="148.5" width="7" height="7" rx="1" fill="#FFFFFF"/>
            <g class="lengan lengan-kiri"><line x1="80" y1="148" x2="80" y2="206" stroke="#BFB2A0" stroke-width="17" stroke-linecap="round"/><line x1="80" y1="148" x2="80" y2="206" stroke="#F5F1E8" stroke-width="13.5" stroke-linecap="round"/><circle cx="80" cy="215" r="7.5" fill="#B98A64"/></g>
            <g class="lengan lengan-kanan"><line x1="120" y1="148" x2="120" y2="206" stroke="#BFB2A0" stroke-width="17" stroke-linecap="round"/><line x1="120" y1="148" x2="120" y2="206" stroke="#F5F1E8" stroke-width="13.5" stroke-linecap="round"/><circle cx="120" cy="215" r="7.5" fill="#B98A64"/></g>
            <g class="kepala">
              <circle cx="${cx}" cy="${cy}" r="${r + 5}" fill="#F3EDE3"/>
              <g clip-path="url(#pjKepala)"><rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" fill="#D9CFC2"/>
                ${im ? `<image href="${esc(D.judul.fotoWajah || D.judul.potret)}" x="${ix.toFixed(1)}" y="${iy.toFixed(1)}" width="${(W * sk).toFixed(1)}" height="${(H * sk).toFixed(1)}"/>` : ''}</g>
              <circle cx="${cx}" cy="${cy}" r="${r + 5}" fill="none" stroke="#8A5A35" stroke-width="2" opacity=".5"/>
            </g>
            <g class="kilau" stroke="#B88A4E" stroke-width="5" stroke-linecap="round">
              <line x1="22" y1="44" x2="6" y2="34"/><line x1="30" y1="14" x2="20" y2="-2"/><line x1="100" y1="-6" x2="100" y2="-24"/><line x1="170" y1="14" x2="180" y2="-2"/><line x1="178" y1="44" x2="194" y2="34"/>
            </g>
          </g></svg>`;
        a.appendChild(p);
        if (stop.some(s => s.titik && s.titik.perkiraan)) a.appendChild(el('div', 'peta-catatan', '* posisi titik masih perkiraan'));
        a.appendChild(kemajuan(0, D.bab.length));
        return a;
      },
      mulai(a) { gambar(a, 0); },
      detak(a, t) { gambar(a, t); }
    };

    function gambar(a, t) {
      if (!a._r) {                                    // simpan rujukan elemen sekali saja
        const q = s => a.querySelector(s), qa = s => [...a.querySelectorAll(s)];
        const jejak = qa('.pj-jejak path');
        a._r = {
          kam: q('.kamera'), darat: q('.pj-darat'), rencana: q('.pj-rencana'), jejakG: q('.pj-jejak'),
          jejak: jejak.map(p => { const L = p.getTotalLength(); p.style.strokeDasharray = L + ' ' + L; return { p, L }; }),
          titik: qa('.pj-titik > g').map(g => { const x = g.querySelector('text'); return { g, cincin: g.querySelector('.cincin'), inti: g.querySelector('.inti'), teks: x, pos: [x.getAttribute('x'), x.getAttribute('y'), x.getAttribute('text-anchor')] }; }),
          kartu: qa('.pj-kartu').map(k => ({ k, anak: [...k.children], foto: [...k.querySelectorAll('.pj-foto img')] })),
          latar: q('.pj-latar'), orang: q('.pejalan'), bayang: q('.bayang'), tubuh: q('.tubuh'),
          kk: q('.kaki-kiri'), kn: q('.kaki-kanan'), lk: q('.lengan-kiri'), ln: q('.lengan-kanan'), kilau: q('.kilau'),
          maju: qa('.kemajuan i'), babKini: -1
        };
      }
      const R = a._r, k = keadaan(t), c = kamera(t, k), z = c.z;
      R.kam.setAttribute('transform', `translate(${c.tx.toFixed(2)},${c.ty.toFixed(2)}) scale(${z.toFixed(4)})`);
      R.darat.setAttribute('stroke-width', (1.3 / z).toFixed(3));
      R.rencana.setAttribute('stroke-width', (3.5 / z).toFixed(3));
      R.rencana.setAttribute('stroke-dasharray', `${(0.1 / z).toFixed(3)} ${(14 / z).toFixed(3)}`);
      R.jejakG.setAttribute('stroke-width', (5.5 / z).toFixed(3));

      // jejak yang sudah dilalui
      let ji = 0;
      stop.forEach(s => {
        if (!s.k) return;
        const j = R.jejak[ji++], f = t < s.mulaiJalan ? 0 : t >= s.tiba ? 1 : halus((t - s.mulaiJalan) / s.lamaJalan);
        j.p.style.strokeDashoffset = (j.L * (1 - f)).toFixed(2);
      });

      // titik tempat
      let ti = 0;
      stop.forEach((s, i) => {
        if (!s.titik) return;
        const m = R.titik[ti++], sampai = t >= s.tiba, kini = sampai && (i === k.i || (s.akhir && t >= s.tiba));
        m.g.setAttribute('transform', `translate(${s.xy[0].toFixed(1)},${s.xy[1].toFixed(1)}) scale(${(1 / z).toFixed(4)})`);
        const muncul = sampai ? pantul(clamp((t - s.tiba) / 0.5, 0, 1)) : 1;
        m.inti.setAttribute('r', sampai ? (kini ? 13 : 9) * muncul : 7);
        m.inti.setAttribute('fill', sampai ? '#8A5A35' : '#F3EDE3');
        m.inti.setAttribute('stroke', sampai ? 'none' : '#B3A089'); m.inti.setAttribute('stroke-width', 3);
        const fr = sampai && kini ? ((t - s.tiba) % 1.8) / 1.8 : 1;
        m.cincin.setAttribute('r', 14 + 26 * fr); m.cincin.setAttribute('opacity', kini ? (0.6 * (1 - fr)).toFixed(3) : 0);
        const sk = stop[k.i], dek = kini ? 999 : Math.hypot(s.xy[0] - k.xy[0], s.xy[1] - k.xy[1]) * z;   // nama yang berdempetan disembunyikan
        m.teks.setAttribute('opacity', sampai ? (clamp((t - s.tiba) / 0.5, 0, 1) * clamp((dek - 70) / 60, 0, 1)).toFixed(3) : 0);
        if (kini) { m.teks.setAttribute('x', 0); m.teks.setAttribute('y', 58); m.teks.setAttribute('text-anchor', 'middle'); }
        else { m.teks.setAttribute('x', m.pos[0]); m.teks.setAttribute('y', m.pos[1]); m.teks.setAttribute('text-anchor', m.pos[2]); }
        m.teks.setAttribute('font-size', kini ? 30 : 23); m.teks.setAttribute('font-weight', kini ? 700 : 500);
        m.teks.setAttribute('fill', kini ? '#2B211A' : '#4D3F33');
      });

      // kartu keterangan
      let maks = 0;
      R.kartu.forEach((x, bi) => {
        const K = kartu[bi], tampil = t >= K.masuk - 0.01 && t < K.keluar + 0.7;
        x.k.style.display = tampil ? '' : 'none';
        if (!tampil) return;
        const keluar = 1 - clamp((t - K.keluar) / 0.6, 0, 1);
        maks = Math.max(maks, clamp((t - K.masuk + 0.3) / 0.8, 0, 1) * keluar);
        x.anak.forEach((n, j) => {
          const u = ease(clamp((t - K.masuk - j * 0.16) / 0.9, 0, 1));
          n.style.opacity = (u * keluar).toFixed(3);
          n.style.transform = `translateY(${((1 - u) * 22).toFixed(1)}px)`;
        });
        if (x.foto.length) {
          const lama = Math.min(K.keluar, total) - K.masuk, per = Math.max(3, lama / x.foto.length), dt = t - K.masuk;
          x.foto.forEach((im, j) => {
            const a0 = j * per, op = j === 0 ? 1 : clamp(dt - a0 + 1, 0, 1);
            im.style.opacity = op.toFixed(3);
            im.style.transform = `scale(${(1.08 - 0.08 * clamp((dt - a0 + 1) / (per + 1), 0, 1)).toFixed(4)})`;
          });
        }
      });
      R.latar.style.opacity = maks.toFixed(3);

      // penanda bab di bawah
      const babKini = stop[k.i].bab;
      if (babKini !== R.babKini) { R.babKini = babKini; R.maju.forEach((n, i) => n.classList.toggle('on', i <= babKini)); }

      // sosok
      const s = stop[k.i];
      let skala = 0.96, op = 1, naik = 0, lk = 7, ln = -7, kk = 0, kn = 0, angkatKiri = 0, angkatKanan = 0, goyang = 0, regang = 1, kilau = 0;
      const um = clamp((t - (stop[0].tiba - 0.7)) / 0.7, 0, 1);
      op = clamp(um * 1.5, 0, 1); skala *= um < 1 ? Math.max(0.001, pantul(um)) : 1;
      if (k.jalan) {
        const sn = Math.sin(k.fase);
        angkatKiri = 10 * Math.max(0, sn); angkatKanan = 10 * Math.max(0, -sn);      // kaki melangkah bergantian
        kk = 9 * Math.max(0, sn) * -s.arah + 4 * s.arah; kn = 9 * Math.max(0, -sn) * -s.arah + 4 * s.arah;
        lk = 7 - 20 * sn; ln = -7 - 20 * sn;
        naik = -6 * Math.abs(sn); goyang = 4 * sn + 4 * s.arah;
      } else if (t >= s.tiba) {
        const nh = s.akhir ? 3 : 2, lh = s.akhir ? 1.6 : 1.15, u = (t - s.tiba) / lh;
        if (u < 1) {                                  // lompat gembira, tangan terangkat
          const h = Math.abs(Math.sin(Math.PI * nh * u)) * (1 - 0.3 * u);
          const angkat = clamp(u / 0.12, 0, 1) * clamp((1 - u) / 0.22, 0, 1);
          naik = -(s.akhir ? 48 : 38) * h; lk = 7 + 140 * angkat; ln = -7 - 140 * angkat;
          kk = 12 * h; kn = -12 * h; regang = 1 + 0.05 * h; kilau = angkat;
        } else if (s.utama || s.akhir) {              // melambai
          const u2 = (t - s.tiba - lh) / 2.2;
          if (u2 < 1) { const e = halus(clamp(u2 / 0.18, 0, 1)) * halus(clamp((1 - u2) / 0.22, 0, 1)); ln = -7 - e * (128 + 22 * Math.sin(u2 * Math.PI * 2 * 3.2)); }
        }
        regang *= 1 + 0.012 * Math.sin(t * 2.4);
      }
      const sx = c.tx + k.xy[0] * z, sy = c.ty + k.xy[1] * z;
      R.orang.style.opacity = op.toFixed(3);
      R.orang.style.transform = `translate(${(sx - 100 * skala).toFixed(1)}px,${(sy - 288 * skala).toFixed(1)}px) scale(${skala.toFixed(4)})`;
      R.tubuh.setAttribute('transform', `translate(0 ${naik.toFixed(2)}) rotate(${goyang.toFixed(2)} 100 288) translate(100 288) scale(1 ${regang.toFixed(4)}) translate(-100 -288)`);
      R.bayang.setAttribute('transform', `translate(100 290) scale(${(1 + naik / 90).toFixed(3)} 1)`);
      R.kk.setAttribute('transform', `translate(0 ${(-angkatKiri).toFixed(2)}) rotate(${kk.toFixed(2)} 90 236)`);
      R.kn.setAttribute('transform', `translate(0 ${(-angkatKanan).toFixed(2)}) rotate(${kn.toFixed(2)} 110 236)`);
      R.lk.setAttribute('transform', `rotate(${lk.toFixed(2)} 80 148)`);
      R.ln.setAttribute('transform', `rotate(${ln.toFixed(2)} 120 148)`);
      R.kilau.setAttribute('opacity', kilau.toFixed(3));
      R.kilau.setAttribute('transform', `translate(100 76) scale(${(0.75 + 0.35 * kilau).toFixed(3)}) translate(-100 -76)`);
    }
    return sc;
  }

  /* ------------------------------------------------------------ adegan */
  const adegan = [];

  // 1. Pembuka
  adegan.push({
    id: 'pembuka', babak: 1, nama: 'Pembuka', dur: DUR.pembuka,
    bangun() {
      const a = el('div', 'adegan gelap');
      a.innerHTML = `<div class="abs miring kalimat" style="top:390px;left:250px;right:250px;text-align:center;font-size:70px;line-height:1.3;color:#F1E7D8">${esc(D.pembuka.kalimat)}</div>
        <div class="abs garis-bawah" style="bottom:120px;left:50%;width:140px;margin-left:-70px;height:1px;background:#8A5A35"></div>`;
      return a;
    },
    mulai(a) {
      kataDemiKata(a.querySelector('.kalimat'), 1.6, 0.32, 1.6, 10);
      anim(a.querySelector('.garis-bawah'), [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 3, 7);
    }
  });

  // 2. Judul
  const posisiFoto = j => `${Math.round((j.posisiFoto?.x ?? 0.5) * 100)}% ${Math.round((j.posisiFoto?.y ?? 0.3) * 100)}%`;
  const FILTER_LEMBUT = 'blur(.7px) sepia(.15) contrast(.92) brightness(1.04) saturate(.94)';   // menyamarkan detail kulit
  adegan.push({
    id: 'judul', babak: 2, nama: 'Judul', dur: DUR.judul,
    bangun() {
      const j = D.judul, a = el('div', 'adegan terang');
      const kata = String(j.judul || '').trim().split(/\s+/).filter(Boolean);
      const judulHTML = kata.length === 2 ? kata.map(esc).join('<br>') : esc(j.judul);
      const terpanjang = Math.max(5, ...kata.map(k => k.length)), total = String(j.judul || '').length;
      const fs = Math.round(Math.min(200, 1650 / terpanjang, total > 13 ? 2200 / Math.sqrt(total * 18) : 200) * UK.judulBesar / 100);
      // logo + judul + kalimat disusun dalam satu kolom yang ditengahkan tegak, jadi judul tidak turun saat logo diperbesar
      a.innerHTML = `<div class="abs kolom-judul" style="left:142px;top:0;bottom:0;width:980px;display:flex;flex-direction:column;justify-content:center">
          <div class="blok-logo" style="display:flex;align-items:center;gap:${Math.round(UK.judulLogo * 0.2)}px;margin-bottom:${Math.round(30 + UK.judulLogo * 0.15)}px">
            <img src="assets/img/logo.png" style="width:${UK.judulLogo}px" alt=""><div class="label" style="color:var(--soga);font-size:${UK.judulLabel}px;letter-spacing:.14em;line-height:1.2">${esc(j.label)}</div></div>
          <div class="serif judul-besar" style="font-size:${fs}px;font-weight:600;letter-spacing:-.02em;line-height:.98">${judulHTML}</div>
          <div class="miring sub" style="font-size:${UK.judulSub}px;color:var(--soga);margin-top:44px;padding-left:8px">${esc(j.sub)}</div>
          <div class="catatan" style="width:${Math.round(Math.max(560, UK.judulCatatan * 25))}px;margin-top:34px;padding-left:8px"><div class="garis" style="width:560px"></div>
            <div style="margin-top:22px;font-size:${UK.judulCatatan}px;color:var(--redup);line-height:1.45">${esc(j.catatan)}</div></div></div>
        ${j.fotoMelebur
          ? (() => {      // mode lebur: foto menempel di dasar layar; posisi dihitung dari ukuran asli foto
              const L = Object.assign({ x: 0.5, ukuran: 1, turun: 0 }, j.lebur || {});
              const rasio = gambarJudul ? gambarJudul.naturalWidth / gambarJudul.naturalHeight : 0.8;
              const h = 1000 * L.ukuran, w = h * rasio, kiri = 620, jangkau = Math.max(260, 1900 - w - kiri), x = kiri + L.x * jangkau;
              return `<div class="abs bingkai melebur" style="left:0;top:0;right:0;bottom:0;overflow:hidden;pointer-events:none">
               <img src="${esc(j.potret)}" alt="Foto Pdt. Fani" style="position:absolute;left:${x.toFixed(0)}px;bottom:${(-L.turun * h).toFixed(0)}px;width:${w.toFixed(0)}px;height:${h.toFixed(0)}px;mix-blend-mode:multiply"></div>`; })()
          : `<div class="abs bingkai" style="right:150px;top:110px;width:640px;height:860px;background:${j.fotoUtuh ? 'transparent' : '#D9CFC2'};overflow:hidden">
               <img src="${esc(j.potret)}" alt="Foto Pdt. Fani" style="width:100%;height:100%;object-fit:${j.fotoUtuh ? 'contain' : 'cover'};object-position:${posisiFoto(j)}"></div>`}`;
      return a;
    },
    mulai(a) {
      munculkan(a.querySelector('.blok-logo'), 0.5);
      anim(a.querySelector('.judul-besar'), [{ opacity: 0, transform: 'translateY(40px)', letterSpacing: '.04em' }, { opacity: 1, transform: 'none', letterSpacing: '-.02em' }], 2.4, 0.9);
      munculkan(a.querySelector('.sub'), 2.6); munculkan(a.querySelector('.catatan'), 3.4);
      // mode lebur: jangan animasikan opacity bingkai (itu membuat grup terpisah sehingga putih tidak bisa melebur)
      anim(a.querySelector(D.judul.fotoMelebur ? '.bingkai img' : '.bingkai'), [{ opacity: 0 }, { opacity: 1 }], 2.2, 0.3);
      anim(a.querySelector('.bingkai img'), [{ filter: 'blur(22px) sepia(.4)', transform: 'scale(1.06)' }, { filter: D.judul.fotoMelebur ? (D.judul.fotoLembut ? 'blur(.7px) saturate(.94)' : 'blur(0)') : D.judul.fotoLembut ? FILTER_LEMBUT : 'blur(0) sepia(.15)', transform: 'scale(1)' }], 6, 0.3, 'cubic-bezier(.2,0,.1,1)');
    }
  });

  // 3. Perjalanan: sosok berjalan di peta, berhenti di setiap tempat
  const pj = D.bab && D.bab.length ? adeganPerjalanan() : null;
  if (pj) adegan.push(pj);

  // 5. Empat tahun bersama
  const kegiatan = daftar(D.fotoKegiatan).map(fileFoto).filter(Boolean);
  adegan.push({
    id: 'bersama', babak: 4, nama: 'Empat tahun bersama', dur: DUR.bersama,
    bangun() {
      const B = D.bersama, a = el('div', 'adegan terang bersama');
      a.innerHTML = `<div class="abs teks-kiri" style="left:150px;top:150px;width:640px">
          <div class="label" style="color:var(--soga)">${esc(B.label)}</div>
          <div class="serif judul" style="font-size:112px;font-weight:600;line-height:1.02;margin-top:28px;letter-spacing:-.015em">${baris(B.judul)}</div>
          <div class="miring periode" style="font-size:40px;color:var(--soga);margin-top:26px">${esc(B.periode)}</div></div>`;
      const ang = daftar(B.angka).filter(x => x && x.label);
      if (ang.length) {
        a.insertAdjacentHTML('beforeend', `<div class="angka">${ang.map(x => `<div><b data-n="${+x.nilai || 0}" data-a="${esc(x.awalan)}">0</b><span>${esc(x.label)}</span></div>`).join('')}</div>
          <div class="abs catatan-angka" style="left:150px;bottom:82px;font-size:17px;color:var(--redup)">${esc(B.catatanAngka || '')}</div>`);
      }
      const wadah = el('div', 'kolom-foto'), tinggi = [300, 380, 260, 340, 320, 280], tema = daftar(B.tema);
      for (let c = 0; c < 3; c++) {
        const kol = el('div', 'kol');
        for (let r = 0; r < 9 && kegiatan.length; r++) {
          const i = (c * 9 + r * 2 + c) % kegiatan.length, h = tinggi[(r + c * 2) % tinggi.length];
          const cap = tema.length ? tema[(c * 4 + r) % tema.length] : '';
          kol.insertAdjacentHTML('beforeend', `<div class="kartu"><div style="height:${h}px"><img src="${esc(kegiatan[i])}" alt=""></div><span>${esc(cap)}</span></div>`);
        }
        wadah.appendChild(kol);
      }
      a.appendChild(wadah);
      a.insertAdjacentHTML('beforeend', '<div class="kabut-atas"></div><div class="kabut-bawah"></div>');
      return a;
    },
    mulai(a) {
      munculkan(a.querySelector('.teks-kiri .label'), 0.5);
      kataDemiKata(a.querySelector('.teks-kiri .judul'), 1.0, 0.3, 1.3, 24);
      munculkan(a.querySelector('.periode'), 2.6);
      munculkan(a.querySelector('.angka'), 4.5); munculkan(a.querySelector('.catatan-angka'), 5.5);
      [...a.querySelectorAll('.kol')].forEach((k, i) => {
        const awal = [-120, -420, -40][i], jarak = [900, 760, 1000][i];
        anim(k, [{ transform: `translateY(${awal}px)` }, { transform: `translateY(${awal - jarak}px)` }], DUR.bersama + CF * 2, 0, 'linear');
        anim(k, [{ opacity: 0 }, { opacity: 1 }], 2, 0.3 + i * 0.4);
      });
    },
    detak(a, t) {
      a.querySelectorAll('.angka b').forEach((b, i) => {
        const p = ease(clamp((t - 5 - i * 0.6) / 3.2, 0, 1));
        b.textContent = (b.dataset.a || '') + Math.round(p * +b.dataset.n).toLocaleString('id-ID');
      });
    }
  });

  // 6. Mosaik
  let mosaik = null;
  adegan.push({
    id: 'mosaik', babak: 5, nama: 'Mosaik kenangan', dur: DUR.mosaik,
    bangun() {
      const MZ = D.mosaik, a = el('div', 'adegan gelap mosaik');
      a.appendChild(el('canvas'));
      a.insertAdjacentHTML('beforeend', `<div class="teks"><div class="label">Mosaik kenangan</div>
        <div class="kalimat">${esc(MZ.kalimat)}</div><div class="ket">${esc(MZ.keterangan)}</div>
        <b>${(MZ.kolom * MZ.baris).toLocaleString('id-ID')}</b><small>${esc(MZ.labelJumlah)}</small></div>`);
      return a;
    },
    mulai(a) {
      const cv = a.querySelector('canvas'), r = clamp(skalaLayar * (devicePixelRatio || 1), 0.5, 2);
      cv.width = Math.round(1920 * r); cv.height = Math.round(1080 * r); cv._r = r;
      const t = a.querySelector('.teks');
      munculkan(t.querySelector('.label'), 24);
      kataDemiKata(t.querySelector('.kalimat'), 24.6, 0.25, 1.4, 12);
      munculkan(t.querySelector('.ket'), 27.5, 1.6);
      munculkan(t.querySelector('b'), 29); munculkan(t.querySelector('small'), 29.4);
    },
    detak(a, t) { const cv = a.querySelector('canvas'); if (mosaik && cv._r) mosaik.render(cv.getContext('2d'), t, cv._r); }
  });

  // 7. Ucapan & doa
  const ucapan = daftar(D.ucapan).filter(u => u && u.tampil !== false);
  const PAKET = Object.assign({ jemaat: { nama: 'Jemaat', detik: 9 }, standard: { nama: 'Standard', detik: 8 }, featured: { nama: 'Featured', detik: 12 }, premium: { nama: 'Premium', detik: 15 } }, D.paket || {});
  const mediaUcapan = u => u.media || u.foto || '';
  const slideUcapan = [];
  (function () {
    const jemaat = ucapan.filter(u => u.paket === 'jemaat');
    ucapan.forEach(u => {
      if (u.paket === 'jemaat') {
        const i = jemaat.indexOf(u);
        if (i % 3 === 0) slideUcapan.push({ tiga: jemaat.slice(i, i + 3), dur: PAKET.jemaat.detik });
      } else slideUcapan.push({ u, dur: (PAKET[u.paket] || PAKET.standard).detik });
    });
  })();
  const semuaNama = ucapan.map(u => u.nama).join('   ·   ');
  let offsetPita = 0;
  slideUcapan.forEach((sl, k) => {
    const mulaiPita = offsetPita; offsetPita += sl.dur;
    const item = sl.tiga ? sl.tiga.map(u => D.ucapan.indexOf(u)) : [D.ucapan.indexOf(sl.u)];
    const sc = {
      id: 'ucapan' + k, babak: 6, nama: sl.tiga ? 'Ucapan · Paket Jemaat' : `Ucapan · ${sl.u.nama}`, dur: sl.dur, item,
      bangun() {
        const a = el('div', 'adegan terang ucapan');
        a.innerHTML = `<div class="atas"><div class="label">Ucapan &amp; doa untuk Pdt. Fani</div><div class="label">${k + 1} / ${slideUcapan.length}</div></div>
          <div class="garis garis-atas"></div>
          <div class="pita"><div>${esc(semuaNama)}   ·   ${esc(semuaNama)}   ·   ${esc(semuaNama)}</div></div><div class="waktu"></div>`;
        if (sl.tiga) {
          a.insertAdjacentHTML('beforeend', `<div class="tiga">${sl.tiga.map(u => `<article><div class="miring pesan">“${esc(u.pesan)}”</div>
            <div><div class="nama">${esc(u.nama)}</div><div class="ket">${esc(u.ket)}</div></div></article>`).join('')}</div>`);
          return a;
        }
        const u = sl.u, src = mediaUcapan(u), video = src && adalahVideo(src, u.jenisMedia);
        const panjang = (u.pesan || '').length, fs = panjang > 260 ? 42 : panjang > 170 ? 48 : 54;
        let posMedia = '', posTeks = '';
        if (video) { posMedia = 'left:150px;top:190px;width:860px;height:720px'; posTeks = 'left:1080px;right:150px;top:230px'; }
        else if (u.paket === 'premium') { posMedia = 'left:150px;top:200px;width:700px;height:700px'; posTeks = 'left:930px;right:150px;top:230px'; }
        else if (u.paket === 'featured') { posMedia = 'right:150px;top:200px;width:600px;height:700px'; posTeks = 'left:150px;width:1000px;top:230px'; }
        else { posMedia = 'right:150px;top:260px;width:380px;height:380px'; posTeks = 'left:150px;width:1160px;top:260px'; }
        if (!src) posTeks = 'left:250px;right:250px;top:260px;text-align:center';
        const mediaHTML = !src ? '' : video
          ? `<div class="foto video" style="${posMedia}"><video src="${esc(src)}" playsinline preload="auto"></video></div>`
          : `<div class="foto" style="${posMedia}"><img src="${esc(src)}" alt=""></div>`;
        a.insertAdjacentHTML('beforeend', `${mediaHTML}
          <div class="abs teks" style="${posTeks}"><div class="kutip">“</div>
          <div class="miring pesan" style="font-size:${video ? Math.min(fs, 44) : fs}px;margin-top:10px">${esc(u.pesan)}</div>
          <div class="nama">${esc(u.nama)}</div><div class="ket">${esc(u.ket)}</div></div>`);
        const v = a.querySelector('video');
        if (v) v.addEventListener('loadedmetadata', () => { if (isFinite(v.duration)) sc.dur = Math.max(sl.dur, v.duration + 1.5); });
        return a;
      },
      mulai(a) {
        const kec = 55;
        anim(a.querySelector('.pita div'), [{ transform: `translateX(${-mulaiPita * kec}px)` }, { transform: `translateX(${-(mulaiPita + 60) * kec}px)` }], 60, 0, 'linear');
        a._waktu = a.querySelector('.waktu');
        const f = a.querySelector('.foto img');
        if (f) anim(f, [{ transform: 'scale(1.1)' }, { transform: 'scale(1)' }], sc.dur + CF, 0, 'linear');
        munculkan(a.querySelector('.foto'), 0.3, 1.4, 0);
        const v = a.querySelector('video');
        if (v) { v.currentTime = 0; setTimeout(() => { if (jalan && a.isConnected) putarVideo(v); }, 900); }
        const tk = a.querySelector('.teks');
        if (tk) { munculkan(tk.querySelector('.kutip'), 0.5); munculkan(tk.querySelector('.pesan'), 0.8, 1.8); munculkan(tk.querySelector('.nama'), 2.2); munculkan(tk.querySelector('.ket'), 2.5); }
        a.querySelectorAll('.tiga article').forEach((x, i) => munculkan(x, 0.4 + i * 0.5, 1.4, 30));
      },
      detak(a, t) { if (a._waktu) a._waktu.style.width = (clamp(t / sc.dur, 0, 1) * 100) + '%'; }
    };
    adegan.push(sc);
  });
  function putarVideo(v) { v.muted = false; v.play().catch(() => { v.muted = true; v.play().catch(() => { }); }); }

  // 8. Penutup
  adegan.push({
    id: 'penutup', babak: 7, nama: 'Penutup', dur: DUR.penutup, akhir: true,
    bangun() {
      const P = D.penutup, a = el('div', 'adegan gelap penutup');
      const latar = P.foto || daftar(D.bab[D.bab.length - 1]?.foto)[0] || '';
      a.innerHTML = `${latar ? `<img class="latar" src="${esc(latar)}" alt="">` : ''}
        <div class="tengah"><div class="ayat">${esc(P.ayat)}</div><div class="label">${esc(P.sumberAyat)}</div>
        <h2>${baris(P.salam)}</h2><div class="dari">${esc(P.dari)}</div></div><div class="tirai"></div>`;
      return a;
    },
    mulai(a) {
      const l = a.querySelector('.latar'); if (l) anim(l, [{ transform: 'scale(1.08)' }, { transform: 'scale(1)' }], DUR.penutup + 2, 0, 'linear');
      munculkan(a.querySelector('.ayat'), 0.8, 2.2); munculkan(a.querySelector('.label'), 2.2);
      kataDemiKata(a.querySelector('h2'), 4.2, 0.28, 1.6, 16);
      munculkan(a.querySelector('.dari'), 9.5, 2);
      anim(a.querySelector('.tirai'), [{ opacity: 0 }, { opacity: 1 }], 5, DUR.penutup - 5, 'ease-in');
    },
    detak(a, t) { musik.akhir = clamp((DUR.penutup - t) / 7, 0, 1); }
  });

  /* ------------------------------------------------------------ mesin */
  const aktif = [];
  let idx = -1, jalan = false;
  function semuaAnimasi(f) { document.getAnimations().forEach(x => { try { x[f](); } catch (e) { } }); }

  function ke(i, segera = false) {
    i = clamp(i, 0, adegan.length - 1);
    const sc = adegan[i];
    idx = i;
    musik.akhir = 1;
    musik.ganti(musik.untukBabak(sc.babak));
    const node = sc.bangun();
    node.style.opacity = segera ? 1 : 0;
    stage.appendChild(node);
    aktif.forEach(x => {
      if (x.keluar == null) {
        x.keluar = x.t + (segera ? 0 : CF);
        x.node.querySelectorAll('video').forEach(v => v.pause());
        if (!segera) anim(x.node, [{ opacity: 1 }, { opacity: 0 }], CF, 0, 'ease-in-out');
      }
    });
    aktif.push({ sc, node, t: 0, keluar: null });
    if (!segera) anim(node, [{ opacity: 0 }, { opacity: 1 }], CF, 0, 'ease-in-out');
    sc.mulai && sc.mulai(node);
    if (!jalan) semuaAnimasi('pause');
    perbaruiHUD();
  }

  let lalu = performance.now();
  function putaran(now) {
    const dt = Math.min(0.1, (now - lalu) / 1000); lalu = now;
    if (jalan) for (const x of aktif) x.t += dt;
    for (const x of aktif) x.sc.detak && x.sc.detak(x.node, x.t);
    for (let k = aktif.length - 1; k >= 0; k--) {
      const x = aktif[k];
      if (x.keluar != null && x.t >= x.keluar) { x.node.remove(); aktif.splice(k, 1); }
    }
    const kini = aktif[aktif.length - 1];
    const tahan = PRATINJAU || (kini && kini.sc.akhir);
    if (jalan && kini && !tahan && kini.t >= kini.sc.dur && idx < adegan.length - 1) ke(idx + 1);
    if (kini) $('#hBar span').style.width = (clamp(kini.t / kini.sc.dur, 0, 1) * 100) + '%';
    musik.detak(jalan ? dt : 0);
    requestAnimationFrame(putaran);
  }

  function setJalan(v) {
    jalan = v;
    semuaAnimasi(v ? 'play' : 'pause');
    stage.querySelectorAll('video').forEach(x => { if (v) { if (aktif.find(a => a.node.contains(x) && a.keluar == null)) putarVideo(x); } else x.pause(); });
    if (v) musik.main(); else musik.jeda();
    $('#hPlay').textContent = v ? '❚❚' : '▶';
  }

  /* ------------------------------------------------------------ HUD operator */
  BABAK.forEach((n, i) => { const b = el('button', '', `${i + 1}·${n}`); b.type = 'button'; b.onclick = () => loncat(i + 1); $('#hBabak').appendChild(b); });
  function loncat(babak) { const i = adegan.findIndex(s => s.babak === babak); if (i >= 0) ke(i); }
  function perbaruiHUD() {
    const sc = adegan[idx]; if (!sc) return;
    $('#hInfo').textContent = `${idx + 1}/${adegan.length} · ${sc.nama}`;
    [...$('#hBabak').children].forEach((b, i) => b.classList.toggle('on', i + 1 === sc.babak));
  }
  let timerHUD;
  if (!PRATINJAU) addEventListener('mousemove', () => {
    $('#hud').classList.remove('sembunyi'); document.body.classList.remove('tanpa-kursor');
    clearTimeout(timerHUD);
    timerHUD = setTimeout(() => { $('#hud').classList.add('sembunyi'); document.body.classList.add('tanpa-kursor'); }, 2600);
  });
  function maju(arah) {                     // di adegan perjalanan: pindah antar-tempat dulu
    const x = aktif[aktif.length - 1];
    if (x && x.keluar == null && x.sc.lompat) { const nt = x.sc.lompat(arah, x.t); if (nt != null) { x.t = nt; return; } }
    ke(idx + arah);
  }
  $('#hPrev').onclick = () => maju(-1);
  $('#hNext').onclick = () => maju(1);
  $('#hPlay').onclick = () => setJalan(!jalan);
  function layarPenuh() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
    else document.documentElement.requestFullscreen().catch(() => { });
  }
  addEventListener('keydown', e => {
    if (e.key === ' ') { e.preventDefault(); setJalan(!jalan); }
    else if (e.key === 'ArrowRight' || e.key === 'PageDown') maju(1);
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') maju(-1);
    else if (e.key.toLowerCase() === 'f') layarPenuh();
    else if (e.key.toLowerCase() === 'm') { musik.izin = !musik.izin; if (musik.izin && jalan) musik.main(); else musik.jeda(); }
    else if (/^[1-7]$/.test(e.key)) loncat(+e.key);
  });

  /* ------------------------------------------------------------ mulai
     Langsung mulai dari Pembuka setelah foto dimuat. Browser tidak mengizinkan suara
     sebelum klik/tombol pertama: musik & suara video menyusul saat operator pertama
     kali menekan tombol apa pun atau mengklik layar (mis. F untuk layar penuh). */
  const cobaMusik = () => { if (jalan) musik.main(); };
  addEventListener('keydown', cobaMusik, true);
  addEventListener('pointerdown', cobaMusik, true);
  if (!PRATINJAU) addEventListener('dblclick', layarPenuh);

  const fotoLain = [D.judul.potret, D.judul.fotoWajah, ...D.bab.flatMap(b => daftar(b.foto)), ...ucapan.map(mediaUcapan).filter(s => s && !adalahVideo(s))];
  const keg = daftar(D.fotoKegiatan);
  Promise.all([Promise.all(keg.map(f => muat(fileFoto(f)))), muat(D.judul.potret), muat(D.judul.fotoWajah || D.judul.potret), muat(D.mosaik?.sumber || D.judul.potret), ...fotoLain.filter(Boolean).map(muat), document.fonts.ready])
    .then(([imgs, potret, fotoWajah, sumberMosaik]) => {
      const ok = []; imgs.forEach((im, i) => { if (im) ok.push({ im, l: typeof keg[i] === 'object' ? keg[i].l : null }); });
      if (sumberMosaik || potret) mosaik = new JKMosaik(ok, sumberMosaik || potret, D.mosaik);
      gambarPotret = fotoWajah || potret; gambarJudul = potret;
      jalan = true;
      let mulaiDi = 0;
      if (PRATINJAU) {
        if (PRATINJAU.item != null) mulaiDi = adegan.findIndex(s => s.item && s.item.includes(PRATINJAU.item));
        else mulaiDi = adegan.findIndex(s => s.id === PRATINJAU.adegan);
        mulaiDi = Math.max(0, mulaiDi);
      }
      ke(mulaiDi, !!PRATINJAU);
      if (PRATINJAU && PRATINJAU.bab != null && adegan[mulaiDi].waktuBab) {      // pratinjau satu bab perjalanan
        aktif[aktif.length - 1].t = adegan[mulaiDi].waktuBab(+PRATINJAU.bab, PRATINJAU.loncat === 'akhir');
      } else if (PRATINJAU && PRATINJAU.loncat) {          // pratinjau: lompat ke dekat akhir adegan
        const x = aktif[aktif.length - 1], s = PRATINJAU.loncat === 'akhir' ? Math.max(0, x.sc.dur - 3) : +PRATINJAU.loncat || 0;
        x.t = s; document.getAnimations().forEach(a => { try { a.currentTime = (a.currentTime || 0) + s * 1000; } catch (e) { } });
      }
      cobaMusik();
      if (PRATINJAU) parent.postMessage({ jenis: 'tampil', adegan: adegan[mulaiDi].id, dur: adegan[mulaiDi].dur }, '*');
    });
  window.JK = { ke, setJalan, maju, get idx() { return idx; }, adegan, musik, atur(t) { const x = aktif[aktif.length - 1]; if (x) x.t = t; }, get t() { const x = aktif[aktif.length - 1]; return x ? x.t : 0; } };
  requestAnimationFrame(putaran);
})();
