/* =====================================================================
   JEJAK KASIH — MODE JELAJAH (versi HP)
   Halaman gulir yang dibangun dari js/data.js, sama dengan tayangan.
   Tidak ada isi yang perlu diatur terpisah.
   ===================================================================== */
(function () {
  'use strict';
  const D = window.JK_DATA, PETA = window.JK_PETA;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const daftar = v => Array.isArray(v) ? v.filter(Boolean) : (v ? [v] : []);
  const baris = arr => daftar(arr).map(esc).join('<br>');
  const fileFoto = f => typeof f === 'string' ? f : f?.file;
  const adalahVideo = (src, jenis) => jenis === 'video' || /\.(mp4|webm|mov|m4v|ogv)$/i.test(src || '');
  const adaKoord = t => !!t && [t.lat, t.lon].every(v => v !== null && v !== undefined && v !== '' && isFinite(+v));
  const J = D.judul || {};
  document.title = `${J.judul || 'Jejak Kasih'} — ${J.sub || ''}`;
  const app = document.getElementById('app');
  let html = '';

  /* ---------- sampul ---------- */
  html += `<header class="sampul">
    <div class="atas"><img src="assets/img/logo.png" alt=""><div class="label">${esc(J.label)}</div></div>
    ${J.potret ? `<div class="potret${J.fotoUtuh ? ' utuh' : ''}${J.fotoLembut ? ' lembut' : ''}${J.fotoMelebur ? ' melebur' : ''}"><img src="${esc(J.potret)}" alt="Foto Pdt. Fani" style="object-position:${Math.round((J.posisiFoto?.x ?? .5) * 100)}% ${Math.round((J.posisiFoto?.y ?? .3) * 100)}%"></div>` : ''}
    <h1>${esc(J.judul)}</h1>
    <div class="sub">${esc(J.sub)}</div>
    ${J.catatan ? `<p class="catatan">${esc(J.catatan)}</p>` : ''}
    <a class="tombol" href="index.html?tayang=1">▶ Putar tayangan (HP mendatar)</a>
    <nav class="lompat"><a href="#perjalanan">Perjalanan</a><a href="#bersama">Kebersamaan</a><a href="#ucapan">Ucapan &amp; doa</a></nav>
  </header>`;

  if (D.pembuka?.kalimat) html += `<section class="pembuka"><p>${esc(D.pembuka.kalimat)}</p></section>`;

  /* ---------- perjalanan ---------- */
  html += `<section id="perjalanan"><div class="label">Perjalanan pelayanan</div><h2 class="judul-bagian">Dari satu tempat ke tempat lain</h2>${petaRute()}`;
  D.bab.forEach(b => {
    const foto = daftar(b.foto);
    html += `<article class="bab"><div class="label">${esc(b.label)}${b.menyusul ? '<span class="menyusul">DATA MENYUSUL</span>' : ''}</div>
      ${b.besar ? `<div class="besar">${esc(b.besar)}</div>` : ''}
      ${daftar(b.judul).length ? `<div class="judul">${baris(b.judul)}</div>` : ''}
      ${b.isi ? `<p class="isi">${esc(b.isi)}</p>` : ''}
      ${b.tempat ? `<div class="tempat">${esc(b.tempat)}</div>` : ''}
      ${foto.length ? `<div class="strip">${foto.map(f => `<figure><img src="${esc(f)}" alt="" loading="lazy">${b.fotoContoh ? '<span class="contoh">FOTO CONTOH</span>' : ''}</figure>`).join('')}</div>` : ''}
      ${foto.length > 1 ? '<div class="catatan-kecil">Geser foto ke samping →</div>' : ''}
    </article>`;
  });
  html += `</section>`;

  /* ---------- kebersamaan ---------- */
  const B = D.bersama || {}, kegiatan = daftar(D.fotoKegiatan).map(fileFoto).filter(Boolean);
  const AWAL = 30;
  html += `<section class="bersama" id="bersama"><div class="label">${esc(B.label)}</div>
    <h2 class="judul-bagian">${baris(B.judul)}</h2><div class="periode">${esc(B.periode)}</div>`;
  const ang = daftar(B.angka).filter(x => x && x.label);
  if (ang.length) html += `<div class="angka">${ang.map(x => `<div><b>${esc(x.awalan || '')}${(+x.nilai || 0).toLocaleString('id-ID')}</b><span>${esc(x.label)}</span></div>`).join('')}</div>
    ${B.catatanAngka ? `<p class="catatan-kecil">${esc(B.catatanAngka)}</p>` : ''}`;
  if (kegiatan.length) {
    html += `<div class="galeri">${kegiatan.map((f, i) => `<button type="button" data-i="${i}"${i >= AWAL ? ' hidden' : ''}><img src="${esc(f)}" alt="" loading="lazy"></button>`).join('')}</div>`;
    if (kegiatan.length > AWAL) html += `<button type="button" class="tombol garis lagi" id="tLagi">Lihat semua ${kegiatan.length} foto</button>`;
  }
  html += `</section>`;

  /* ---------- ucapan ---------- */
  const ucapan = daftar(D.ucapan).filter(u => u && u.tampil !== false);
  html += `<section class="ucapan" id="ucapan"><div class="label">Ucapan &amp; doa</div><h2 class="judul-bagian">Untuk Pdt. Fani</h2>
    <p class="jumlah">${ucapan.length} ucapan dari jemaat dan sahabat</p>`;
  ucapan.forEach(u => {
    const src = u.media || u.foto || '', video = src && adalahVideo(src, u.jenisMedia);
    const media = !src || u.paket === 'jemaat' ? '' : video
      ? `<div class="media"><video src="${esc(src)}" controls playsinline preload="metadata"></video></div>`
      : `<div class="media"><img src="${esc(src)}" alt="" loading="lazy"></div>`;
    html += `<article class="kartu-ucapan">${media}<div class="teks"><p class="pesan">“${esc(u.pesan)}”</p>
      <div class="nama">${esc(u.nama)}</div>${u.ket ? `<div class="ket">${esc(u.ket)}</div>` : ''}</div></article>`;
  });
  html += `</section>`;

  /* ---------- penutup ---------- */
  const P = D.penutup || {};
  html += `<footer class="penutup"><div class="ayat">${esc(P.ayat)}</div><div class="sumber">${esc(P.sumberAyat)}</div>
    <h2>${baris(P.salam)}</h2><div class="dari">${esc(P.dari)}</div>
    <a class="tombol" href="index.html?tayang=1">▶ Putar tayangan</a></footer>`;

  app.innerHTML = html;

  /* ---------- peta rute statis ---------- */
  function petaRute() {
    if (!PETA) return '';
    const pr = (lat, lon) => [(lon - PETA.lon0) * PETA.k, (PETA.lat0 - lat) * PETA.k];
    const pts = [];
    D.bab.forEach(b => daftar(b.titik).filter(adaKoord).forEach(t => pts.push({ ...t, xy: pr(+t.lat, +t.lon) })));
    if (!pts.length) return '';
    // batas peta ikut memperhitungkan panjang nama tempat agar tidak terpotong
    const fs0 = (Math.max(...pts.map(p => p.xy[0])) - Math.min(...pts.map(p => p.xy[0])) + 300) / 30, lebar = p => (String(p.nama).length + 1) * fs0 * 0.56;
    const xs = pts.flatMap(p => [p.xy[0] - (p.label === 'kiri' ? lebar(p) + fs0 : 40), p.xy[0] + ((p.label || 'kanan') === 'kanan' ? lebar(p) + fs0 : 40), ...(p.label === 'atas' || p.label === 'bawah' ? [p.xy[0] - lebar(p) / 2 - 20, p.xy[0] + lebar(p) / 2 + 20] : [])]), ys = pts.map(p => p.xy[1]);
    let x0 = Math.min(...xs) - 20, x1 = Math.max(...xs) + 20, y0 = Math.min(...ys) - 70, y1 = Math.max(...ys) + 70;
    if ((x1 - x0) / (y1 - y0) < 1.3) { const c = (x0 + x1) / 2, w = (y1 - y0) * 1.3; x0 = c - w / 2; x1 = c + w / 2; }
    const W = x1 - x0, fs = W / 30, P = PETA.provinsi;
    let d = '';
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1].xy, b = pts[i].xy, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L, ny = dx / L, lift = Math.min(160, L * 0.2), s = ny > 0 ? -1 : 1;
      d += `M${a[0].toFixed(1)},${a[1].toFixed(1)} Q${(mx + nx * lift * s).toFixed(1)},${(my + ny * lift * s).toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)} `;
    }
    const lbl = { kiri: [-1, .35, 'end'], kanan: [1, .35, 'start'], atas: [0, -1, 'middle'], bawah: [0, 1.9, 'middle'] };
    const titik = pts.map((p, i) => {
      const [ax, ay, an] = lbl[p.label] || lbl.kanan, akhir = i === pts.length - 1;
      return `<circle cx="${p.xy[0]}" cy="${p.xy[1]}" r="${fs * (akhir ? .42 : .3)}" fill="#8A5A35"/>
        <text x="${p.xy[0] + ax * fs * .7}" y="${p.xy[1] + ay * fs * .9}" text-anchor="${an}" font-size="${fs}" font-family="DM Sans" font-weight="${akhir ? 700 : 500}" fill="#2B211A">${esc(p.nama)}${p.perkiraan ? '*' : ''}</text>`;
    }).join('');
    return `<div class="peta-rute"><svg viewBox="${x0.toFixed(0)} ${y0.toFixed(0)} ${W.toFixed(0)} ${(y1 - y0).toFixed(0)}" xmlns="http://www.w3.org/2000/svg">
      <path d="${P.jateng}${P.diy}" fill="#E7DDCC" stroke="#CDBEA6" vector-effect="non-scaling-stroke"/><path d="${P.bali}" fill="#E7DDCC" stroke="#CDBEA6" vector-effect="non-scaling-stroke"/>
      <path d="${P.jatim}" fill="#DCCDB5" stroke="#C6B396" vector-effect="non-scaling-stroke"/>
      <path d="${d}" fill="none" stroke="#8A5A35" stroke-width="2.5" stroke-linecap="round" vector-effect="non-scaling-stroke"/>${titik}</svg></div>
      ${pts.some(p => p.perkiraan) ? '<div class="catatan-kecil">* posisi titik masih perkiraan</div>' : ''}`;
  }

  /* ---------- galeri: lihat semua & perbesar ---------- */
  const tLagi = document.getElementById('tLagi');
  if (tLagi) tLagi.onclick = () => { document.querySelectorAll('.galeri button[hidden]').forEach(b => b.hidden = false); tLagi.remove(); };
  const kotak = document.getElementById('kotakFoto'), kImg = kotak.querySelector('img');
  let kini = 0;
  const buka = i => { kini = (i + kegiatan.length) % kegiatan.length; kImg.src = kegiatan[kini]; kotak.hidden = false; };
  document.querySelectorAll('.galeri button').forEach(b => b.onclick = () => buka(+b.dataset.i));
  kotak.querySelector('.tutup').onclick = () => { kotak.hidden = true; };
  kotak.querySelector('.kiri').onclick = e => { e.stopPropagation(); buka(kini - 1); };
  kotak.querySelector('.kanan').onclick = e => { e.stopPropagation(); buka(kini + 1); };
  kotak.onclick = e => { if (e.target === kotak || e.target === kImg) kotak.hidden = true; };
  let x0 = null;
  kotak.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  kotak.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) buka(kini + (dx < 0 ? 1 : -1)); x0 = null; });
  addEventListener('keydown', e => { if (kotak.hidden) return; if (e.key === 'Escape') kotak.hidden = true; if (e.key === 'ArrowRight') buka(kini + 1); if (e.key === 'ArrowLeft') buka(kini - 1); });

  /* ---------- musik latar (diputar setelah tombol ditekan) ---------- */
  const lagu = D.musik?.lagu || {};
  const srcMusik = [lagu.ucapan, lagu.pembuka, lagu.mosaik].find(v => v && v !== '-');
  if (srcMusik) {
    const au = new Audio(srcMusik), t = document.getElementById('tMusik');
    au.loop = true; au.volume = 0.5; t.hidden = false; t.classList.add('mati'); t.title = 'Putar musik';
    t.onclick = () => { if (au.paused) { au.play().catch(() => { }); t.classList.remove('mati'); } else { au.pause(); t.classList.add('mati'); } };
    document.querySelectorAll('video').forEach(v => v.addEventListener('play', () => { if (!au.paused) { au.pause(); t.classList.add('mati'); } }));
  }
})();
