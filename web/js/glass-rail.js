/* ==========================================================================
   TOKO BERKAH — glass-rail.js
   Rail kaca mengapung: salinan menu sidebar yang bisa digeser dengan mouse
   atau jari, dengan efek pegas (spring) seperti kaca basah.
   --------------------------------------------------------------------------
   PETA FILE — cari teks "BAGIAN n":
     BAGIAN 1  KONFIGURASI & PEMBANTU   CONFIG, navsNow(), activeIndex()
     BAGIAN 2  MEMBANGUN RAIL           build(), applyExpanded()
     BAGIAN 3  FISIKA PEGAS & RENDER    tick(), springTo(), snapTo(), render()
     BAGIAN 4  GESER (DRAG)             onDown(), onMove(), onUp()
     BAGIAN 5  SINKRON & PENGAWASAN     sync(), polling build()
   ========================================================================== */

/* GX RAIL v4 — floating glass rail, semua ukuran layar */
(function () {
  'use strict';

  /* ========================================================================
     BAGIAN 1 — KONFIGURASI & PEMBANTU
     Semua angka geser/pegas ada di CONFIG. SLOT = jarak antar ikon (px),
     DETACH = jarak tarik sebelum rail "lepas" dari menu, SPRING = kekakuan (k)
     dan redaman (z) untuk tiap animasi.
     ======================================================================== */

  /* TUNING KNOBS - ubah angka di sini saja */
  var CONFIG = {
    SLOT: 52,
    DETACH: 32,
    SPRING: {
      pos: { k: 260, z: 0.55 },
      pull: { k: 340, z: 0.3 },
      rubber: { k: 300, z: 0.55 }
    },
    STRETCH_MAX: 1.5,
    SCALE_X: 0.55,
    SCALE_Y: 0.22
  };

  var SLOT = CONFIG.SLOT,
    DETACH = CONFIG.DETACH;

  function navsNow() {
    return Array.prototype.slice.call(document.querySelectorAll('.side .nav'));
  }
  function activeIndex() {
    var ns = navsNow(),
      on = -1;
    for (var i = 0; i < ns.length; i++) if (ns[i].classList.contains('on')) on = i;
    return on;
  }

  /* ========================================================================
     BAGIAN 2 — MEMBANGUN RAIL
     Membuat elemen #gxRail (salinan ikon dari .side .nav), menempelkannya ke
     body, lalu menyiapkan tombol buka/tutup tulisan menu.
     ======================================================================== */

  /* Bangun / hapus rail sesuai keberadaan menu.
     Dipanggil berulang (polling) agar sidebar langsung muncul saat login
     dan hilang saat logout TANPA perlu refresh. */
  /* Label menu: ambil teks .ln saja (badge angka "Stok Menipis2" tidak ikut) */
  function navLabel(nav) {
    var ln = nav.querySelector('.ln');
    return (ln || nav).textContent.trim();
  }
  /* Bongkar rail lama: lepas semua listener document + animasi supaya tidak menumpuk */
  function destroyRail(rail) {
    if (!rail) return;
    if (rail._destroy) rail._destroy();
    rail.remove();
  }

  function build() {
    var existing = document.getElementById('gxRail');
    var ns = navsNow();

    if (!ns.length) {
      destroyRail(existing);
      document.documentElement.classList.remove('gx-rail-expanded');
      return;
    }
    if (existing) {
      if (existing.querySelectorAll('.gx-rail-item').length === ns.length) {
        /* rail sudah ada: tetap samakan indikator dengan menu aktif tiap polling */
        if (existing._sync) existing._sync();
        return;
      }
      destroyRail(existing);
    }

    var rail = document.createElement('div');
    rail.className = 'gx-rail';
    rail.id = 'gxRail'; // dipakai build() untuk mendeteksi rail yang sudah ada

    /* Tombol buka/tutup tulisan menu. Wajib ada karena applyExpanded() dan
       listener klik di bawahnya memakai variabel toggle. */
    var toggle = document.createElement('button');
    toggle.className = 'gx-rail-toggle';
    toggle.type = 'button';
    rail.appendChild(toggle);

    /* Merek toko di kepala rail — mengisi ruang kosong di atas ikon menu. */
    var brand = document.createElement('div');
    brand.className = 'gx-rail-brand';
    brand.innerHTML =
      '<img class="gx-brand-logo" src="assets/logo-ikon.png" alt="" />' +
      '<span class="gx-brand-txt"><b>Toko Berkah</b><small>Kasir &amp; Stok</small></span>';
    rail.appendChild(brand);

    /* Indikator bulat yang bergerak mengikuti ikon aktif (dipakai render()). */
    var ind = document.createElement('div');
    ind.className = 'gx-rail-ind';
    rail.appendChild(ind);

    var items = ns.map(function (nav, i) {
      var b = document.createElement('button');
      b.className = 'gx-rail-item';
      b.type = 'button';
      b.title = navLabel(nav);
      var svg = nav.querySelector('svg');
      b.appendChild(svg ? svg.cloneNode(true) : document.createTextNode('\u2022'));
      var lbl = document.createElement('span');
      lbl.className = 'gx-lbl';
      lbl.textContent = navLabel(nav);
      b.appendChild(lbl);
      b.addEventListener('click', function () {
        if (moved >= 6) return;
        var n = navsNow()[i];
        if (n) n.click();
      });
      rail.appendChild(b);
      return b;
    });

    /* Kaki rail — pengisi ruang kosong di bawah ikon: identitas pengguna
       yang sedang masuk + tombol Keluar (memicu tombol logout di header
       agar logika konfirmasi keluar tetap satu sumber). */
    var foot = document.createElement('div');
    foot.className = 'gx-rail-foot';
    rail.appendChild(foot);

    function renderFoot() {
      var u = (window.__gxMe && window.__gxMe()) || null,
        nm = (u && u.nama ? String(u.nama) : 'Pengguna').trim(),
        peran = u ? (u.bisa_kelola_barang === false ? 'Kasir' : 'Pemilik') : '',
        out = document.querySelector('[data-act="logout"]');
      foot.innerHTML = '';
      var who = document.createElement('div');
      who.className = 'gx-foot-who';
      who.title = u && u.email ? nm + ' — ' + u.email : nm;
      who.innerHTML = '<span class="gx-foot-av"></span><span class="gx-foot-txt"><b></b><small></small></span>';
      who.querySelector('.gx-foot-av').textContent = nm.charAt(0).toUpperCase();
      who.querySelector('b').textContent = nm;
      who.querySelector('small').textContent = peran;
      foot.appendChild(who);
      if (out) {
        var btn = document.createElement('button');
        btn.className = 'gx-foot-out';
        btn.type = 'button';
        btn.title = 'Keluar';
        btn.setAttribute('aria-label', 'Keluar');
        btn.innerHTML = '<span class="tgl-label" hidden>Keluar</span>';
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          out.click();
        });
        foot.appendChild(btn);
      }
    }
    renderFoot();
    rail._renderFoot = renderFoot;

    document.body.appendChild(rail);
    rail.classList.add('built');

    function applyExpanded(exp) {
      rail.classList.toggle('collapsed', !exp);
      document.documentElement.classList.toggle('gx-rail-expanded', exp);
      toggle.title = exp ? 'Sembunyikan tulisan menu' : 'Tampilkan tulisan menu';
      toggle.querySelector('.tgl-label').textContent = exp ? 'Sembunyikan' : 'Menu';
      toggle.querySelector('.chev').textContent = exp ? '\u00ab' : '\u00bb';
    }
    toggle.innerHTML = '<span class="chev"></span><span class="tgl-label"></span>';
    applyExpanded(window.innerWidth >= 992);
    rail._applyExpanded = applyExpanded;
    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      applyExpanded(rail.classList.contains('collapsed'));
    });

    /* ======================================================================
       BAGIAN 3 — FISIKA PEGAS & RENDER
       pos    : posisi rail antar ikon, pull : tarikan samping saat digeser,
       rubber : pantulan naik-turun rail. tiap objek punya raf sendiri.
       ====================================================================== */

    var pos = { x: 0, v: 0, t: 0, k: CONFIG.SPRING.pos.k, z: CONFIG.SPRING.pos.z, raf: null },
      pull = { x: 0, v: 0, t: 0, k: CONFIG.SPRING.pull.k, z: CONFIG.SPRING.pull.z, raf: null },
      rubber = { x: 0, v: 0, t: 0, k: CONFIG.SPRING.rubber.k, z: CONFIG.SPRING.rubber.z, raf: null };

    function tick(s, cb) {
      s.raf = requestAnimationFrame(function () {
        var f = -s.k * (s.x - s.t) - 2 * s.z * Math.sqrt(s.k) * s.v;
        s.v += f / 60;
        s.x += s.v / 60;
        cb(s.x);
        if (Math.abs(s.v) > 0.002 || Math.abs(s.x - s.t) > 0.002) tick(s, cb);
        else {
          s.x = s.t;
          cb(s.x);
          s.raf = null;
        }
      });
    }
    function springTo(s, target, k, z, cb) {
      s.t = target;
      s.k = k;
      s.z = z;
      if (!s.raf) tick(s, cb);
    }
    function snapTo(i, k, z) {
      springTo(pos, i * SLOT, k, z, render);
    }

    function render() {
      var p = pull.x,
        stretch = Math.min(Math.abs(p) / DETACH, CONFIG.STRETCH_MAX),
        scX = 1 + stretch * CONFIG.SCALE_X * (Math.abs(p) > 0 ? 1 : 0),
        scY = 1 - Math.min(Math.abs(p) / DETACH, 1) * CONFIG.SCALE_Y * (Math.abs(p) > 0 ? 1 : 0);
      /* posisi & tinggi penanda mengikuti item pertama yang sebenarnya, supaya tetap lurus
         walau tinggi tombol "Sembunyikan"/font berubah (mis. font cadangan belum termuat) */
      if (items[0]) {
        ind.style.top = items[0].offsetTop + 'px';
        ind.style.height = items[0].offsetHeight + 'px';
      }
      ind.style.transform =
        'translate(0,' + pos.x + 'px) translateX(' + p + 'px) scale(' + scX.toFixed(3) + ',' + scY.toFixed(3) + ')';
      rail.style.transform = 'translateY(-50%) translateY(' + rubber.x + 'px)';
    }

    var COUNT = items.length,
      MAX = (COUNT - 1) * SLOT;
    /* ======================================================================
       BAGIAN 4 — GESER (DRAG)
       onDown/onMove/onUp menangani mouse & sentuh: tarik ke atas/bawah untuk
       pindah ikon, tarik ke samping untuk efek "lepas", lepas dekat ikon
       maka rail menempel lagi (snapTo).
       ====================================================================== */

    var dragging = false,
      detached = false,
      startY = 0,
      startX = 0,
      baseX = 0,
      moved = 0,
      downItem = null;

    function onDown(e) {
      if (e.target.closest('.gx-rail-toggle')) return;
      if (dragging) return;
      /* setPointerCapture membelokkan event click ke rail, jadi item yang ditekan dicatat di sini */
      downItem = e.target.closest ? e.target.closest('.gx-rail-item') : null;
      var pt = e.touches ? e.touches[0] : e;
      dragging = true;
      detached = false;
      moved = 0;
      startY = pt.clientY;
      startX = pt.clientX;
      baseX = pos.x;
      pos.v = 0;
      pull.v = 0;
      pull.x = 0;
      rubber.v = 0;
      rail.classList.add('grabbing');
      try {
        if (e.pointerId != null) rail.setPointerCapture(e.pointerId);
      } catch (_) {}
      if (e.preventDefault) e.preventDefault();
      render();
    }
    function onMove(e) {
      if (!dragging) return;
      var pt = e.touches ? e.touches[0] : e;
      var dy = pt.clientY - startY,
        dx = pt.clientX - startX;
      moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
      var target = baseX + dy;
      if (target < 0) {
        rubber.t = -4 * Math.min(Math.abs(target) / 120, 1);
        target = 0;
      } else if (target > MAX) {
        rubber.t = 4 * Math.min((target - MAX) / 120, 1);
        target = MAX;
      } else rubber.t = 0;

      var side = dx;
      if (Math.abs(side) > DETACH) detached = true;
      if (detached) {
        pos.t = Math.max(0, Math.min(MAX, target));
        pos.x = pos.t;
        pull.t = side;
        pull.x = side;
        rubber.t = 0;
      } else {
        springTo(pos, target, 380, 0.9, render);
        springTo(pull, 0, 340, 0.3, render);
      }
      if (!rubber.raf) tick(rubber, render);
      render();
      if (e.cancelable) e.preventDefault();
    }
    function onUp() {
      if (!dragging) return;
      dragging = false;
      rail.classList.remove('grabbing');
      if (detached) {
        springTo(pull, 0, CONFIG.SPRING.pull.k, CONFIG.SPRING.pull.z, render);
        springTo(pos, Math.round(pos.t / SLOT) * SLOT, CONFIG.SPRING.pull.k, CONFIG.SPRING.pull.z, render);
        springTo(rubber, 0, CONFIG.SPRING.rubber.k, CONFIG.SPRING.rubber.z, render);
        setTimeout(function () {
          detached = false;
        }, 350);
      } else {
        var i = Math.round(pos.t / SLOT);
        springTo(pos, i * SLOT, CONFIG.SPRING.pos.k, CONFIG.SPRING.pos.z, render);
        springTo(pull, 0, CONFIG.SPRING.pos.k, CONFIG.SPRING.pos.z, render);
        springTo(rubber, 0, CONFIG.SPRING.rubber.k, CONFIG.SPRING.rubber.z, render);
        if (moved >= 6) {
          var n = navsNow()[i];
          if (n) n.click();
        } else if (downItem) {
          /* tap biasa: navigasi ke menu aslinya */
          var n2 = navsNow()[items.indexOf(downItem)];
          if (n2) n2.click();
        }
      }
      downItem = null;
    }

    rail.addEventListener('pointerdown', onDown);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    rail.addEventListener('mousedown', onDown);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    rail.addEventListener('touchstart', onDown, { passive: false });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onUp);

    rail._destroy = function () {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onUp);
      [pos, pull, rubber].forEach(function (s) {
        if (s.raf) cancelAnimationFrame(s.raf);
      });
    };

    /* ======================================================================
       BAGIAN 5 — SINKRON & PENGAWASAN
       sync() menyamakan posisi rail dengan menu yang sedang aktif; build()
       dipanggil berkala (polling) agar rail muncul/hilang tanpa refresh.
       ====================================================================== */

    var currentOn = -1,
      currentWho = '';
    function sync() {
      var on = activeIndex();
      if (on >= 0 && on !== currentOn) {
        currentOn = on;
        items.forEach(function (t, j) {
          t.classList.toggle('active', j === on);
        });
        snapTo(on, CONFIG.SPRING.pos.k, CONFIG.SPRING.pos.z);
      }
      /* Nama pengguna bisa berubah setelah data dimuat: gambar ulang kaki rail
         hanya bila namanya benar-benar berganti. */
      var u = (window.__gxMe && window.__gxMe()) || null,
        who = u && u.nama ? String(u.nama) : '';
      if (who !== currentWho) {
        currentWho = who;
        renderFoot();
      }
    }
    rail._sync = sync;
    sync();
    // font web yang termuat belakangan mengubah ukuran: hitung ulang posisi penanda
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { render(); });
    window.addEventListener('load', function () { render(); });
    window.addEventListener('resize', function () { render(); });
  }

  // Saat layar melewati batas 992px, lebarkan (desktop) atau ciutkan (HP) rail otomatis,
  // supaya rail tidak menutupi konten setelah resize/rotasi layar
  var lastWide = window.innerWidth >= 992;
  window.addEventListener('resize', function () {
    var wide = window.innerWidth >= 992;
    if (wide === lastWide) return;
    lastWide = wide;
    var r = document.getElementById('gxRail');
    if (r && r._applyExpanded) r._applyExpanded(wide);
  });

  // Polling berkelanjutan agar rail otomatis muncul/hilang saat login/logout TANPA refresh
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', function () {
      build();
      setInterval(build, 300);
    });
  else {
    build();
    setInterval(build, 300);
  }
})();
