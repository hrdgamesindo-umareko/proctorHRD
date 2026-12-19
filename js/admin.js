/*
 * ProctorHRD — admin.js
 * Panel HR Admin & Assessor:
 *  - Dashboard Ringkasan & Integritas
 *  - Live Monitoring + Tindakan Pengawas (Warn, Broadcast, Reset Login, DQ, Pulihkan, Tambah Waktu)
 *  - Modul Kompetensi & Bank Soal (PG A-E, SJT/Likert berbobot per opsi, Essay/Studi Kasus + Import/Export Excel/CSV)
 *  - Jadwal Asesmen (Rekrutmen, Uji Kompetensi, Sertifikasi, Pre/Post Test, Psikotes, Passing Grade, Pakta)
 *  - Koreksi Studi Kasus & Rekomendasi HR
 *  - Hasil, Analitik Dimensi Kompetensi, Pre-Test vs Post-Test, & Log Pelanggaran
 *  - Manajemen Karyawan, Kandidat & Staf HR + Talent Pool (CRM) + Notifikasi WA/Email + Pengaturan
 */
(function () {
  'use strict';
  const P = window.PCBT;
  const appEl = document.getElementById('app');

  let _sesi = null;
  let _boot = null;
  let _route = 'dash';
  let _monTimer = null;
  let _monUjianId = '';

  const MENU = [
    { sec: 'Utama' },
    { id: 'dash', label: 'Dashboard HRD', icon: 'dashboard' },
    { id: 'monitor', label: 'Live Monitoring', icon: 'monitor_heart' },
    { sec: 'Asesmen & Kompetensi' },
    { id: 'modul', label: 'Modul Kompetensi', icon: 'layers', countKey: 'mapel' },
    { id: 'soal', label: 'Bank Soal (PG/SJT/Essay)', icon: 'quiz', countKey: 'soal' },
    { id: 'ujian', label: 'Jadwal Asesmen', icon: 'event_note', countKey: 'ujianAktif' },
    { id: 'koreksi', label: 'Koreksi Studi Kasus', icon: 'rate_review' },
    { sec: 'Laporan & Analitik' },
    { id: 'hasil', label: 'Hasil & Analitik HR', icon: 'analytics' },
    { id: 'log', label: 'Log Pelanggaran', icon: 'gpp_maybe' },
    { sec: 'SDM & Komunikasi', adminOnly: true },
    { id: 'users', label: 'Karyawan & Kandidat', icon: 'groups', adminOnly: true },
    { id: 'crm', label: 'Talent Pool & WA Blast', icon: 'contacts', adminOnly: true },
    { id: 'notif', label: 'Notifikasi WA/Email', icon: 'notifications_active', adminOnly: true },
    { id: 'settings', label: 'Pengaturan & Suara', icon: 'settings', adminOnly: true }
  ];

  function stopTimers() {
    if (_monTimer) { clearInterval(_monTimer); _monTimer = null; }
  }

  function renderShell() {
    const me = (_boot && _boot.me) || _sesi.me;
    const isAdm = P.isAdmin(me.role);
    const cnt = (_boot && _boot.counts) || {};
    const inst = (_boot && _boot.settings && _boot.settings.NAMA_INSTITUSI) || 'ProctorHRD';

    let navHtml = '';
    MENU.forEach(function (it) {
      if (it.adminOnly && !isAdm) return;
      if (it.sec) { navHtml += '<div class="sb-sec">' + P.esc(it.sec) + '</div>'; return; }
      const cVal = it.countKey && cnt[it.countKey] !== undefined ? '<span class="nav-cnt">' + cnt[it.countKey] + '</span>' : '';
      navHtml += '<button type="button" class="nav-item ' + (_route === it.id ? 'active' : '') + '" data-nav="' + it.id + '">' +
        '<span class="nav-left"><span class="ms">' + it.icon + '</span><span>' + P.esc(it.label) + '</span></span>' + cVal + '</button>';
    });

    appEl.innerHTML =
      '<div class="shell">' +
        '<aside class="sidebar" id="sb">' +
          '<div class="sb-brand">' +
            '<div class="brand-mark"><span class="ms fill">verified_user</span></div>' +
            '<div><div class="brand-name" style="color:#fff">ProctorHRD</div><div class="brand-sub" style="color:var(--gold-soft)">' + P.esc(inst) + '</div></div>' +
          '</div>' +
          '<div class="sb-user">' +
            '<div class="avatar">' + P.esc(me.inisial || 'HR') + '</div>' +
            '<div style="min-width:0;flex:1"><div style="font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + P.esc(me.nama) + '</div>' +
            '<div class="tiny" style="color:#b7cfc3">' + P.esc(me.roleLabel || me.role) + '</div></div>' +
          '</div>' +
          '<nav class="sb-nav">' + navHtml + '</nav>' +
          '<div style="border-top:1px solid rgba(255,255,255,.1);padding-top:10px;display:flex;gap:8px">' +
            '<button type="button" class="nav-item" id="btn-chg-pass"><span class="nav-left"><span class="ms">key</span><span>Ganti Sandi</span></span></button>' +
            '<button type="button" class="nav-item" id="btn-logout"><span class="nav-left"><span class="ms">logout</span><span>Keluar</span></span></button>' +
          '</div>' +
        '</aside>' +
        '<div class="main">' +
          '<header class="topbar">' +
            '<div class="topbar-l">' +
              '<button type="button" class="icon-btn mob-menu" id="btn-mob-sb"><span class="ms">menu</span></button>' +
              '<h3 id="page-title">Dashboard HRD</h3>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:8px">' +
              '<a href="./verify.html" target="_blank" rel="noopener" class="btn btn-ghost btn-sm"><span class="ms">qr_code_2</span>Verifikasi QR</a>' +
              '<button type="button" class="btn btn-gold btn-sm" id="btn-refresh-page"><span class="ms">refresh</span>Muat Ulang</button>' +
            '</div>' +
          '</header>' +
          '<main class="content" id="page-body"></main>' +
        '</div>' +
      '</div>';

    document.querySelectorAll('[data-nav]').forEach(function (b) {
      b.onclick = function () {
        document.getElementById('sb').classList.remove('open');
        navigate(b.getAttribute('data-nav'));
      };
    });
    document.getElementById('btn-mob-sb').onclick = function () { document.getElementById('sb').classList.toggle('open'); };
    document.getElementById('btn-logout').onclick = P.logout;
    document.getElementById('btn-chg-pass').onclick = openGantiSandi;
    document.getElementById('btn-refresh-page').onclick = function () { loadPage(true); };
  }

  function navigate(id, param) {
    stopTimers();
    _route = id;
    if (id === 'monitor' && param) _monUjianId = param;
    location.hash = '#/' + id;
    renderShell();
    loadPage(false);
  }

  function setBody(title, html) {
    const t = document.getElementById('page-title');
    const b = document.getElementById('page-body');
    if (t) t.textContent = title;
    if (b) b.innerHTML = html;
  }

  function loadingHtml(msg) {
    return '<div class="card" style="text-align:center;padding:36px"><p class="muted">' + P.esc(msg || 'Memuat data...') + '</p></div>';
  }

  async function loadPage(fresh) {
    const map = {
      dash: pageDash, monitor: pageMonitor, modul: pageModul, soal: pageSoal,
      ujian: pageUjian, koreksi: pageKoreksi, hasil: pageHasil, log: pageLog,
      users: pageUsers, crm: pageCrm, notif: pageNotif, settings: pageSettings
    };
    const fn = map[_route] || pageDash;
    await fn(fresh);
  }

  // =========================================================================
  // 1. DASHBOARD HRD
  // =========================================================================
  async function pageDash(fresh) {
    setBody('Dashboard HRD', loadingHtml('Memuat ringkasan asesmen HRD...'));
    const r = await P.api('dash.summary', { _fresh: !!fresh });
    if (!r.success) return setBody('Dashboard HRD', '<div class="card"><p>' + P.esc(r.message) + '</p></div>');
    const d = r.data, k = d.kartu || {}, ig = d.integritas || {}, hist = d.hist || [0,0,0,0,0,0];
    const maxH = Math.max.apply(null, hist.concat([1]));
    const labels = ['<50', '50-59', '60-69', '70-79', '80-89', '90+'];

    const sesiRows = (d.sesi || []).slice(0, 12).map(function (s) {
      const katBadge = s.kategori === 'berjalan' ? '<span class="badge b-ok">Berjalan</span>'
        : s.kategori === 'mendatang' ? '<span class="badge b-gold">Mendatang</span>' : '<span class="badge b-neu">Selesai</span>';
      return '<tr>' +
        '<td><b>' + P.esc(s.nama) + '</b><div class="tiny muted">' + P.esc(s.jenisAsesmen) + ' · ' + P.esc(s.mapel) + '</div></td>' +
        '<td><code>' + P.esc(s.token) + '</code></td>' +
        '<td>' + katBadge + '</td>' +
        '<td>' + s.rampung + '/' + (s.target || s.peserta) + (s.flag ? ' <span class="badge b-warn">' + s.flag + ' flag</span>' : '') + '</td>' +
        '<td><button type="button" class="btn btn-ghost btn-sm" data-mon="' + P.esc(s.id) + '">Monitor</button></td>' +
      '</tr>';
    }).join('');

    setBody('Dashboard HRD',
      '<div class="grid4" style="margin-bottom:18px">' +
        '<div class="card kpi"><span class="label">Asesmen Aktif</span><span class="val">' + (k.ujianAktif || 0) + '</span><span class="sub">' + (k.mendatang || 0) + ' jadwal mendatang</span></div>' +
        '<div class="card kpi"><span class="label">Peserta Hari Ini</span><span class="val">' + (k.pesertaHariIni || 0) + '</span><span class="sub">' + ((d.online && d.online.siswa) || 0) + ' sedang mengerjakan online</span></div>' +
        '<div class="card kpi"><span class="label">Rata-rata Skor (30h)</span><span class="val">' + P.fmtNum(k.rata) + '</span><span class="sub">Skala 0–100</span></div>' +
        '<div class="card kpi"><span class="label">Ter-flag Integritas</span><span class="val" style="color:' + (k.flag ? 'var(--bad)' : 'var(--ok)') + '">' + (k.flag || 0) + '</span><span class="sub">Hari ini</span></div>' +
      '</div>' +
      '<div class="grid2" style="margin-bottom:18px">' +
        '<div class="card">' +
          '<div class="card-hd"><h4>Distribusi Skor Terakhir</h4><span class="tiny muted">' + P.esc(d.histUjian || '-') + (d.histAvg !== null ? ' · Rata-rata ' + P.fmtNum(d.histAvg) : '') + '</span></div>' +
          '<div class="bars">' + hist.map(function (v, i) {
            return '<div class="bar-col"><span class="tiny muted">' + v + '</span><div class="bar-fill ' + (i >= 4 ? 'gold' : '') + '" style="height:' + Math.max(6, Math.round(v / maxH * 90)) + '%"></div><span class="tiny">' + labels[i] + '</span></div>';
          }).join('') + '</div>' +
        '</div>' +
        '<div class="card">' +
          '<div class="card-hd"><h4>Integritas &amp; Tim HR Online</h4><span class="tiny muted">' + ((d.online && d.online.staf) || []).length + ' staf aktif</span></div>' +
          '<div class="grid3" style="margin-bottom:14px">' +
            '<div style="background:var(--ok-bg);padding:12px;border-radius:14px"><div class="tiny">Aman</div><b style="font-size:22px;color:var(--ok)">' + (ig.aman || 0) + '</b></div>' +
            '<div style="background:var(--warn-bg);padding:12px;border-radius:14px"><div class="tiny">Peringatan</div><b style="font-size:22px;color:var(--warn)">' + (ig.peringatan || 0) + '</b></div>' +
            '<div style="background:var(--bad-bg);padding:12px;border-radius:14px"><div class="tiny">Diskualifikasi</div><b style="font-size:22px;color:var(--bad)">' + (ig.dq || 0) + '</b></div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' + ((d.online && d.online.staf) || []).map(function (s) {
            return '<span class="badge b-neu">' + P.esc(s.nama) + ' (' + P.esc(s.role) + ')</span>';
          }).join('') + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-hd"><h4>Jadwal Asesmen Terbaru</h4><button class="btn btn-forest btn-sm" id="btn-go-ujian">Kelola Jadwal</button></div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Asesmen</th><th>Token</th><th>Status</th><th>Progres</th><th>Aksi</th></tr></thead><tbody>' +
        (sesiRows || '<tr><td colspan="5" class="muted">Belum ada jadwal asesmen.</td></tr>') + '</tbody></table></div>' +
      '</div>');

    document.getElementById('btn-go-ujian').onclick = function () { navigate('ujian'); };
    document.querySelectorAll('[data-mon]').forEach(function (b) {
      b.onclick = function () { navigate('monitor', b.getAttribute('data-mon')); };
    });
  }

  // =========================================================================
  // 2. LIVE MONITORING
  // =========================================================================
  async function pageMonitor() {
    setBody('Live Monitoring', loadingHtml('Memuat daftar asesmen...'));
    const ru = await P.api('ujian.list', {});
    if (!ru.success) return setBody('Live Monitoring', '<div class="card"><p>' + P.esc(ru.message) + '</p></div>');
    const list = ru.data || [];
    if (!list.length) return setBody('Live Monitoring', '<div class="card"><p class="muted">Belum ada jadwal asesmen.</p></div>');
    if (!_monUjianId || !list.some(function (u) { return u.id === _monUjianId; })) {
      const aktif = list.find(function (u) { return u.status === 'Aktif'; });
      _monUjianId = (aktif || list[0]).id;
    }

    setBody('Live Monitoring',
      '<div class="card" style="margin-bottom:16px">' +
        '<div class="card-hd">' +
          '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
            '<select class="sel" id="mon-sel" style="min-width:280px">' + list.map(function (u) {
              return '<option value="' + P.esc(u.id) + '" ' + (u.id === _monUjianId ? 'selected' : '') + '>' + P.esc(u.nama) + ' (' + P.esc(u.token) + ' · ' + P.esc(u.status) + ')</option>';
            }).join('') + '</select>' +
            '<button class="btn btn-gold btn-sm" id="mon-bc-btn"><span class="ms">campaign</span>Siaran ke Peserta</button>' +
            '<button class="btn btn-ghost btn-sm" id="mon-ext-all"><span class="ms">more_time</span>+Waktu Semua</button>' +
          '</div>' +
          '<span class="tiny muted" id="mon-upd">Auto-refresh 10 dtk</span>' +
        '</div>' +
        '<div class="grid4" id="mon-kpi"></div>' +
      '</div>' +
      '<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Peserta</th><th>Status</th><th>Progres</th><th>Pelanggaran</th><th>Sisa Waktu</th><th>Tindakan Pengawas</th></tr></thead><tbody id="mon-rows"></tbody></table></div></div>');

    document.getElementById('mon-sel').onchange = function (e) { _monUjianId = e.target.value; refreshMonitor(); };
    document.getElementById('mon-bc-btn').onclick = function () {
      const msg = prompt('Ketik pesan siaran ke semua peserta aktif (kosongkan untuk hapus siaran):');
      if (msg === null) return;
      P.api('mon.broadcast', { id: _monUjianId, pesan: msg }).then(function (res) {
        P.toast(res.message, res.success ? 'ok' : 'bad');
        refreshMonitor();
      });
    };
    document.getElementById('mon-ext-all').onclick = function () {
      const m = prompt('Tambah waktu berapa menit untuk semua peserta aktif?', '10');
      if (!m) return;
      P.api('mon.extend', { id: _monUjianId, menit: Number(m) }).then(function (res) {
        P.toast(res.message, res.success ? 'ok' : 'bad');
        refreshMonitor();
      });
    };

    await refreshMonitor();
    _monTimer = setInterval(refreshMonitor, 10000);
  }

  async function refreshMonitor() {
    const r = await P.api('mon.live', { id: _monUjianId });
    if (!r.success) return;
    const d = r.data, h = d.hitung || {};
    const kpi = document.getElementById('mon-kpi');
    const tbody = document.getElementById('mon-rows');
    const upd = document.getElementById('mon-upd');
    if (!kpi || !tbody) return;
    if (upd) upd.textContent = 'Diperbarui ' + P.fmtTgl(d.now);
    kpi.innerHTML =
      '<div style="background:var(--s-low);padding:10px 14px;border-radius:14px"><span class="tiny muted">Masuk / Target</span><div style="font-weight:800;font-size:20px">' + (h.semua || 0) + ' / ' + ((h.semua || 0) + (h.belum || 0)) + '</div></div>' +
      '<div style="background:var(--ok-bg);padding:10px 14px;border-radius:14px"><span class="tiny">Normal / Selesai</span><div style="font-weight:800;font-size:20px;color:var(--ok)">' + (h.normal || 0) + ' / ' + (h.selesai || 0) + '</div></div>' +
      '<div style="background:var(--warn-bg);padding:10px 14px;border-radius:14px"><span class="tiny">Peringatan / Offline</span><div style="font-weight:800;font-size:20px;color:var(--warn)">' + (h.peringatan || 0) + ' / ' + (h.offline || 0) + '</div></div>' +
      '<div style="background:var(--bad-bg);padding:10px 14px;border-radius:14px"><span class="tiny">Kritis / DQ</span><div style="font-weight:800;font-size:20px;color:var(--bad)">' + (h.kritis || 0) + '</div></div>';

    tbody.innerHTML = (d.peserta || []).map(function (p) {
      const stCls = p.state === 'dq' ? 'b-bad' : p.state === 'selesai' ? 'b-ok' : p.level === 'kritis' ? 'b-bad' : p.level === 'peringatan' ? 'b-warn' : 'b-neu';
      return '<tr>' +
        '<td><b>' + P.esc(p.nama) + '</b><div class="tiny muted">' + P.esc(p.nis) + ' · ' + P.esc(p.kelas || '-') + (p.jabatan ? ' · ' + P.esc(p.jabatan) : '') + '</div></td>' +
        '<td><span class="badge ' + stCls + '">' + P.esc(p.state.toUpperCase()) + '</span>' + (p.fokus === 0 ? ' <span class="badge b-warn">Blur</span>' : '') + '</td>' +
        '<td>' + p.n + '/' + p.N + (p.ragu ? ' <span class="tiny muted">(' + p.ragu + ' ragu)</span>' : '') + '</td>' +
        '<td><b>' + p.viol + '</b>/' + p.batas + '</td>' +
        '<td>' + (p.sisa !== null ? P.fmtDurasi(p.sisa) : '-') + '</td>' +
        '<td style="display:flex;gap:5px;flex-wrap:wrap">' +
          '<button class="btn btn-ghost btn-sm" data-act="warn" data-h="' + P.esc(p.h) + '">Peringatkan</button>' +
          '<button class="btn btn-ghost btn-sm" data-act="reset" data-h="' + P.esc(p.h) + '">Reset Login</button>' +
          '<button class="btn btn-ghost btn-sm" data-act="extend" data-h="' + P.esc(p.h) + '">+Waktu</button>' +
          (p.status === 'Diskualifikasi'
            ? '<button class="btn btn-forest btn-sm" data-act="restore" data-h="' + P.esc(p.h) + '">Pulihkan</button>'
            : '<button class="btn btn-danger btn-sm" data-act="dq" data-h="' + P.esc(p.h) + '">DQ</button>') +
        '</td>' +
      '</tr>';
    }).join('') || '<tr><td colspan="6" class="muted">Belum ada peserta masuk sesi ini.</td></tr>';

    tbody.querySelectorAll('[data-act]').forEach(function (b) {
      b.onclick = async function () {
        const act = b.getAttribute('data-act'), hId = b.getAttribute('data-h');
        let res;
        if (act === 'warn') {
          const msg = prompt('Pesan peringatan langsung ke layar peserta:', 'Mohon fokus ke layar asesmen Anda.');
          if (msg === null) return;
          res = await P.api('mon.warn', { h: hId, pesan: msg });
        } else if (act === 'reset') {
          res = await P.api('mon.reset', { h: hId });
        } else if (act === 'extend') {
          const m = prompt('Tambah menit untuk peserta ini:', '10');
          if (!m) return;
          res = await P.api('mon.extend', { h: hId, menit: Number(m) });
        } else if (act === 'dq') {
          const al = prompt('Alasan diskualifikasi:');
          if (al === null) return;
          res = await P.api('mon.dq', { h: hId, alasan: al });
        } else if (act === 'restore') {
          const ljt = confirm('Pulihkan agar peserta bisa LANJUT mengerjakan (OK) atau hitung ulang nilai terakhir (Cancel)?');
          res = await P.api('mon.restore', { h: hId, lanjut: ljt });
        }
        if (res) P.toast(res.message, res.success ? 'ok' : 'bad');
        refreshMonitor();
      };
    });
  }

  // =========================================================================
  // 3. MODUL KOMPETENSI (Mapel)
  // =========================================================================
  async function pageModul() {
    setBody('Modul Kompetensi', loadingHtml('Memuat modul kompetensi...'));
    const r = await P.api('mapel.list', {});
    if (!r.success) return setBody('Modul Kompetensi', '<div class="card"><p>' + P.esc(r.message) + '</p></div>');
    const rows = r.data || [];

    setBody('Modul Kompetensi',
      '<div class="card">' +
        '<div class="card-hd"><h4>Daftar Modul / Kategori Kompetensi</h4>' +
          '<button class="btn btn-gold btn-sm" id="btn-add-mpl"><span class="ms">add</span>Tambah Modul</button></div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Kode</th><th>Nama Modul</th><th>Kategori</th><th>Target Jabatan</th><th>Assessor</th><th>Jumlah Soal</th><th>Aksi</th></tr></thead><tbody>' +
        (rows.map(function (m) {
          return '<tr><td><code>' + P.esc(m.kode || '-') + '</code></td><td><b>' + P.esc(m.nama) + '</b><div class="tiny muted">' + P.esc(m.deskripsi) + '</div></td>' +
            '<td><span class="badge b-neu">' + P.esc(m.kategori || '-') + '</span></td><td>' + P.esc(m.targetJabatan || '-') + '</td>' +
            '<td>' + P.esc(m.namaGuru) + '</td><td><b>' + m.soal + '</b></td>' +
            '<td style="display:flex;gap:6px"><button class="btn btn-ghost btn-sm" data-em="' + P.esc(m.id) + '">Edit</button>' +
            '<button class="btn btn-danger btn-sm" data-dm="' + P.esc(m.id) + '">Hapus</button></td></tr>';
        }).join('') || '<tr><td colspan="7" class="muted">Belum ada modul kompetensi.</td></tr>') +
        '</tbody></table></div>' +
      '</div>');

    function openForm(m) {
      m = m || {};
      P.modal({
        title: m.id ? 'Edit Modul Kompetensi' : 'Tambah Modul Kompetensi',
        html:
          '<div class="grid2">' +
            '<div class="fg"><label class="label">Nama Modul</label><input class="inp" id="m-nama" value="' + P.esc(m.nama || '') + '" placeholder="Mis. Kompetensi Operasional & K3"></div>' +
            '<div class="fg"><label class="label">Kode Modul</label><input class="inp" id="m-kode" value="' + P.esc(m.kode || '') + '" placeholder="OPS-K3"></div>' +
          '</div>' +
          '<div class="grid2">' +
            '<div class="fg"><label class="label">Kategori Kompetensi</label><select class="sel" id="m-kat">' +
              ['Hard Skill', 'Soft Skill', 'SOP & Kepatuhan', 'Psikotes & Kognitif', 'Leadership'].map(function (k) {
                return '<option ' + (m.kategori === k ? 'selected' : '') + '>' + k + '</option>';
              }).join('') + '</select></div>' +
            '<div class="fg"><label class="label">Target Jabatan / Level</label><input class="inp" id="m-jab" value="' + P.esc(m.targetJabatan || '') + '" placeholder="Staff / Supervisor"></div>' +
          '</div>' +
          '<div class="fg"><label class="label">Deskripsi Singkat</label><textarea class="txt" id="m-desc">' + P.esc(m.deskripsi || '') + '</textarea></div>',
        footer: '<button class="btn btn-ghost" onclick="PCBT.closeModal()">Batal</button><button class="btn btn-gold" id="m-save">Simpan</button>'
      });
      document.getElementById('m-save').onclick = async function () {
        const res = await P.api('mapel.save', {
          id: m.id || '', nama: document.getElementById('m-nama').value, kode: document.getElementById('m-kode').value,
          kategori: document.getElementById('m-kat').value, targetJabatan: document.getElementById('m-jab').value,
          deskripsi: document.getElementById('m-desc').value
        });
        P.toast(res.message, res.success ? 'ok' : 'bad');
        if (res.success) { P.closeModal(); pageModul(); }
      };
    }

    document.getElementById('btn-add-mpl').onclick = function () { openForm(); };
    document.querySelectorAll('[data-em]').forEach(function (b) {
      b.onclick = function () { openForm(rows.find(function (x) { return x.id === b.getAttribute('data-em'); })); };
    });
    document.querySelectorAll('[data-dm]').forEach(function (b) {
      b.onclick = async function () {
        if (!confirm('Hapus modul kompetensi ini?')) return;
        const res = await P.api('mapel.delete', { id: b.getAttribute('data-dm') });
        P.toast(res.message, res.success ? 'ok' : 'bad');
        if (res.success) pageModul();
      };
    });
  }

  // =========================================================================
  // 4. BANK SOAL (PG A-E, SJT/Likert berbobot per opsi, Essay/Studi Kasus)
  // =========================================================================
  async function pageSoal() {
    setBody('Bank Soal Kompetensi', loadingHtml('Memuat bank soal...'));
    const rm = await P.api('mapel.list', {});
    const moduls = (rm && rm.data) || [];
    if (!moduls.length) return setBody('Bank Soal Kompetensi', '<div class="card"><p>Buat terlebih dahulu Modul Kompetensi sebelum menambah soal.</p></div>');

    let curMapel = moduls[0].id;
    let curTipe = '';
    let allSoal = [];

    setBody('Bank Soal Kompetensi',
      '<div class="card" style="margin-bottom:16px">' +
        '<div class="card-hd">' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
            '<select class="sel" id="s-mpl" style="min-width:240px">' + moduls.map(function (m) {
              return '<option value="' + P.esc(m.id) + '">' + P.esc(m.nama) + '</option>';
            }).join('') + '</select>' +
            '<select class="sel" id="s-tipe" style="width:150px"><option value="">Semua Tipe</option><option value="PG">Pilihan Ganda</option><option value="SJT">SJT / Likert</option><option value="Essay">Essay / Kasus</option></select>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button class="btn btn-ghost btn-sm" id="btn-exp-soal"><span class="ms">download</span>Export</button>' +
            '<button class="btn btn-ghost btn-sm" id="btn-imp-soal"><span class="ms">upload_file</span>Import</button>' +
            '<button class="btn btn-gold btn-sm" id="btn-add-soal"><span class="ms">add</span>Tambah Soal</button>' +
          '</div>' +
        '</div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Tipe</th><th>Dimensi / Level</th><th>Pertanyaan</th><th>Bobot</th><th>Aksi</th></tr></thead><tbody id="s-rows"></tbody></table></div>' +
      '</div>');

    async function loadList() {
      const r = await P.api('soal.list', { mapel: curMapel, tipe: curTipe });
      allSoal = (r && r.data) || [];
      const tb = document.getElementById('s-rows');
      if (!tb) return;
      tb.innerHTML = allSoal.map(function (q) {
        const tbBadge = q.tipe === 'SJT' ? 'b-gold' : q.tipe === 'Essay' ? 'b-warn' : 'b-ok';
        return '<tr>' +
          '<td><span class="badge ' + tbBadge + '">' + P.esc(q.tipe) + '</span></td>' +
          '<td><b>' + P.esc(q.dimensi || '-') + '</b><div class="tiny muted">' + P.esc(q.level || '-') + '</div></td>' +
          '<td style="max-width:440px">' + P.esc(q.q.slice(0, 140)) + (q.q.length > 140 ? '…' : '') +
            (q.tipe === 'PG' ? '<div class="tiny muted">Kunci: <b>' + P.esc(q.kunci) + '</b></div>' :
             q.tipe === 'SJT' ? '<div class="tiny muted">Bobot opsi: <code>' + P.esc(JSON.stringify(q.bobotOpsi || {})) + '</code></div>' : '') + '</td>' +
          '<td><b>' + q.bobot + '</b></td>' +
          '<td style="display:flex;gap:6px"><button class="btn btn-ghost btn-sm" data-eq="' + P.esc(q.id) + '">Edit</button>' +
          '<button class="btn btn-danger btn-sm" data-dq="' + P.esc(q.id) + '">Hapus</button></td>' +
        '</tr>';
      }).join('') || '<tr><td colspan="5" class="muted">Belum ada soal pada filter ini.</td></tr>';

      tb.querySelectorAll('[data-eq]').forEach(function (b) {
        b.onclick = function () { openSoalModal(allSoal.find(function (x) { return x.id === b.getAttribute('data-eq'); })); };
      });
      tb.querySelectorAll('[data-dq]').forEach(function (b) {
        b.onclick = async function () {
          if (!confirm('Hapus soal ini?')) return;
          const res = await P.api('soal.delete', { ids: [b.getAttribute('data-dq')] });
          P.toast(res.message, res.success ? 'ok' : 'bad');
          if (res.success) loadList();
        };
      });
    }

    function openSoalModal(q) {
      q = q || { tipe: 'PG', bobot: 10, level: 'Menengah', bobotOpsi: { A: 4, B: 3, C: 2, D: 1 } };
      P.modal({
        wide: true,
        title: q.id ? 'Edit Butir Soal' : 'Tambah Butir Soal',
        html:
          '<div class="grid3">' +
            '<div class="fg"><label class="label">Tipe Soal</label><select class="sel" id="q-tipe">' +
              '<option value="PG" ' + (q.tipe === 'PG' ? 'selected' : '') + '>Pilihan Ganda (PG)</option>' +
              '<option value="SJT" ' + (q.tipe === 'SJT' ? 'selected' : '') + '>SJT / Psikotes Skala</option>' +
              '<option value="Essay" ' + (q.tipe === 'Essay' ? 'selected' : '') + '>Essay / Studi Kasus</option>' +
            '</select></div>' +
            '<div class="fg"><label class="label">Dimensi Kompetensi</label><input class="inp" id="q-dim" value="' + P.esc(q.dimensi || '') + '" placeholder="Mis. Integritas / Excel / K3"></div>' +
            '<div class="fg"><label class="label">Level Kesulitan</label><select class="sel" id="q-lvl">' +
              ['Dasar', 'Menengah', 'Lanjutan', 'Manajerial'].map(function (l) {
                return '<option ' + (q.level === l ? 'selected' : '') + '>' + l + '</option>';
              }).join('') + '</select></div>' +
          '</div>' +
          '<div class="fg"><label class="label">Pertanyaan / Skenario Kasus</label><textarea class="txt" id="q-text" rows="4">' + P.esc(q.q || '') + '</textarea></div>' +
          '<div id="q-opsi-wrap">' +
            '<div class="grid2">' +
              ['A', 'B', 'C', 'D', 'E'].map(function (k) {
                const val = q[k.toLowerCase()] || '';
                const boVal = q.bobotOpsi && q.bobotOpsi[k] !== undefined ? q.bobotOpsi[k] : (k === 'A' ? 4 : k === 'B' ? 3 : k === 'C' ? 2 : k === 'D' ? 1 : '');
                return '<div class="fg"><label class="label">Opsi ' + k + (k === 'E' ? ' (Opsional)' : '') + '</label>' +
                  '<div style="display:flex;gap:6px">' +
                    '<input class="inp" id="q-o-' + k + '" value="' + P.esc(val) + '" placeholder="Teks opsi ' + k + '">' +
                    '<input class="inp q-sjt-wt" id="q-w-' + k + '" type="number" min="0" step="0.5" style="width:82px" value="' + P.esc(boVal) + '" title="Skor opsi ' + k + ' (khusus SJT)">' +
                  '</div></div>';
              }).join('') +
            '</div>' +
          '</div>' +
          '<div class="grid3">' +
            '<div class="fg" id="q-kunci-wrap"><label class="label" id="q-kunci-lbl">Kunci Jawaban / Rubrik</label><input class="inp" id="q-kunci" value="' + P.esc(q.kunci || '') + '" placeholder="A/B/C/D/E atau rubrik"></div>' +
            '<div class="fg" id="q-bobot-wrap"><label class="label">Bobot Nilai Maks</label><input class="inp" id="q-bobot" type="number" min="1" step="0.5" value="' + P.esc(q.bobot || 10) + '"></div>' +
            '<div class="fg"><label class="label">URL Gambar Lampiran (opsional)</label><input class="inp" id="q-img" value="' + P.esc(q.img || '') + '" placeholder="https://..."></div>' +
          '</div>',
        footer: '<button class="btn btn-ghost" onclick="PCBT.closeModal()">Batal</button><button class="btn btn-gold" id="q-save">Simpan Soal</button>'
      });

      function syncTipeUI() {
        const t = document.getElementById('q-tipe').value;
        document.getElementById('q-opsi-wrap').style.display = t === 'Essay' ? 'none' : 'block';
        document.querySelectorAll('.q-sjt-wt').forEach(function (el) { el.style.display = t === 'SJT' ? 'block' : 'none'; });
        document.getElementById('q-bobot-wrap').style.display = t === 'SJT' ? 'none' : 'block';
        document.getElementById('q-kunci-lbl').textContent = t === 'PG' ? 'Kunci Jawaban (A–E)' : t === 'SJT' ? 'Catatan Interpretasi (opsional)' : 'Rubrik Penilaian Essay';
      }
      document.getElementById('q-tipe').onchange = syncTipeUI;
      syncTipeUI();

      document.getElementById('q-save').onclick = async function () {
        const t = document.getElementById('q-tipe').value;
        const bobotOpsi = {};
        if (t === 'SJT') {
          ['A', 'B', 'C', 'D', 'E'].forEach(function (k) {
            if (document.getElementById('q-o-' + k).value.trim()) {
              bobotOpsi[k] = Number(document.getElementById('q-w-' + k).value || 0);
            }
          });
        }
        const res = await P.api('soal.save', {
          soal: {
            id: q.id || '', mapel: curMapel, tipe: t, q: document.getElementById('q-text').value,
            a: document.getElementById('q-o-A').value, b: document.getElementById('q-o-B').value,
            c: document.getElementById('q-o-C').value, d: document.getElementById('q-o-D').value,
            e: document.getElementById('q-o-E').value, kunci: document.getElementById('q-kunci').value,
            bobot: Number(document.getElementById('q-bobot').value || 1),
            dimensi: document.getElementById('q-dim').value, level: document.getElementById('q-lvl').value,
            bobotOpsi: t === 'SJT' ? bobotOpsi : '', img: document.getElementById('q-img').value
          }
        });
        P.toast(res.message, res.success ? 'ok' : 'bad');
        if (res.success) { P.closeModal(); loadList(); }
      };
    }

    document.getElementById('s-mpl').onchange = function (e) { curMapel = e.target.value; loadList(); };
    document.getElementById('s-tipe').onchange = function (e) { curTipe = e.target.value; loadList(); };
    document.getElementById('btn-add-soal').onclick = function () { openSoalModal(); };
    document.getElementById('btn-exp-soal').onclick = function () {
      const hdr = ['ID_Soal', 'Tipe_Soal', 'Dimensi_Kompetensi', 'Level_Kesulitan', 'Pertanyaan', 'Opsi_A', 'Opsi_B', 'Opsi_C', 'Opsi_D', 'Opsi_E', 'Kunci_Jawaban', 'Bobot_Nilai', 'Bobot_Opsi_JSON', 'Gambar_URL'];
      const rows = allSoal.map(function (q) {
        return [q.id, q.tipe, q.dimensi, q.level, q.q, q.a, q.b, q.c, q.d, q.e, q.kunci, q.bobot, q.bobotOpsi ? JSON.stringify(q.bobotOpsi) : '', q.img];
      });
      P.downloadXlsxOrCsv('BankSoal-' + curMapel, hdr, rows);
    };
    document.getElementById('btn-imp-soal').onclick = function () {
      P.modal({
        title: 'Import Bank Soal (Excel / CSV)',
        html:
          '<p class="tiny muted" style="margin-bottom:12px">Gunakan kolom: <code>Tipe_Soal</code> (PG/SJT/Essay), <code>Dimensi_Kompetensi</code>, <code>Level_Kesulitan</code>, <code>Pertanyaan</code>, <code>Opsi_A..E</code>, <code>Kunci_Jawaban</code>, <code>Bobot_Nilai</code>, <code>Bobot_Opsi_JSON</code>.</p>' +
          '<div class="fg"><label class="label">Pilih File (.xlsx / .csv)</label><input type="file" class="inp" id="imp-s-file" accept=".xlsx,.xls,.csv"></div>' +
          '<div class="fg"><label class="label">Mode Import</label><select class="sel" id="imp-s-mode"><option value="tambah">Tambahkan / Perbarui</option><option value="timpa">Timpa seluruh soal modul ini</option></select></div>' +
          '<div id="imp-s-log" class="tiny"></div>',
        footer: '<button class="btn btn-ghost" id="btn-tpl-soal">Unduh Template CSV</button><button class="btn btn-gold" id="btn-run-imp-soal">Jalankan Import</button>'
      });
      document.getElementById('btn-tpl-soal').onclick = function () {
        P.downloadCsv('Template-BankSoal-HRD.csv',
          ['Tipe_Soal', 'Dimensi_Kompetensi', 'Level_Kesulitan', 'Pertanyaan', 'Opsi_A', 'Opsi_B', 'Opsi_C', 'Opsi_D', 'Opsi_E', 'Kunci_Jawaban', 'Bobot_Nilai', 'Bobot_Opsi_JSON'],
          [
            ['PG', 'Kepatuhan SOP', 'Dasar', 'Contoh pertanyaan PG?', 'Opsi 1', 'Opsi 2', 'Opsi 3', 'Opsi 4', '', 'A', '10', ''],
            ['SJT', 'Integritas', 'Menengah', 'Contoh situasi SJT?', 'Respon terbaik', 'Respon cukup', 'Respon kurang', 'Respon buruk', '', '', '30', '{"A":30,"B":20,"C":10,"D":0}'],
            ['Essay', 'Problem Solving', 'Lanjutan', 'Studi kasus uraian?', '', '', '', '', '', 'Rubrik penilaian', '30', '']
          ]);
      };
      document.getElementById('btn-run-imp-soal').onclick = async function () {
        const f = document.getElementById('imp-s-file').files[0];
        if (!f) return P.toast('Pilih file terlebih dahulu.', 'warn');
        try {
          const rows = await P.parseSpreadsheetFile(f);
          const res = await P.api('soal.import', { mapel: curMapel, mode: document.getElementById('imp-s-mode').value, rows: rows });
          P.toast(res.message, res.success ? 'ok' : 'bad');
          if (res.success && res.data) {
            document.getElementById('imp-s-log').innerHTML = 'Berhasil: <b>' + res.data.berhasil + '</b> · Gagal: <b>' + res.data.gagal.length + '</b>' +
              (res.data.gagal.length ? '<br>' + res.data.gagal.slice(0, 8).map(function (g) { return 'Baris ' + g.baris + ': ' + P.esc(g.alasan); }).join('<br>') : '');
            loadList();
          }
        } catch (e) { P.toast(e.message, 'bad'); }
      };
    };

    loadList();
  }

  // =========================================================================
  // 5. JADWAL ASESMEN
  // =========================================================================
  async function pageUjian() {
    setBody('Jadwal Asesmen', loadingHtml('Memuat jadwal asesmen...'));
    const [ru, rm] = await Promise.all([P.api('ujian.list', {}), P.api('mapel.list', {})]);
    const list = (ru && ru.data) || [], moduls = (rm && rm.data) || [];

    setBody('Jadwal Asesmen',
      '<div class="card">' +
        '<div class="card-hd"><h4>Daftar Sesi Asesmen &amp; Seleksi</h4>' +
          '<button class="btn btn-gold btn-sm" id="btn-add-uj"><span class="ms">add</span>Buat Jadwal Asesmen</button></div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Asesmen</th><th>Jenis &amp; Target</th><th>Token</th><th>Passing Grade</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
        (list.map(function (u) {
          const stB = u.status === 'Aktif' ? 'b-ok' : u.status === 'Draft' ? 'b-gold' : 'b-neu';
          return '<tr>' +
            '<td><b>' + P.esc(u.nama) + '</b><div class="tiny muted">' + P.esc(u.namaMapel) + ' · ' + u.durasi + ' mnt · ' + P.fmtTgl(u.mulai) + '</div></td>' +
            '<td><span class="badge b-neu">' + P.esc(u.jenisAsesmen) + '</span> <span class="tiny muted">' + P.esc(u.targetPeserta) + (u.kelas ? ' (' + P.esc(u.kelas) + ')' : '') + '</span></td>' +
            '<td><code>' + P.esc(u.token) + '</code></td>' +
            '<td>' + (u.passingGrade > 0 ? '<b>' + u.passingGrade + '</b>' : '<span class="muted">Pemetaan</span>') + '</td>' +
            '<td><span class="badge ' + stB + '">' + P.esc(u.status) + '</span></td>' +
            '<td style="display:flex;gap:5px;flex-wrap:wrap">' +
              (u.status === 'Draft' ? '<button class="btn btn-forest btn-sm" data-st="Aktif" data-id="' + P.esc(u.id) + '">Aktifkan</button>' : '') +
              (u.status === 'Aktif' ? '<button class="btn btn-ghost btn-sm" data-st="Selesai" data-id="' + P.esc(u.id) + '">Tutup</button>' : '') +
              '<button class="btn btn-ghost btn-sm" data-eu="' + P.esc(u.id) + '">Edit</button>' +
              '<button class="btn btn-ghost btn-sm" data-mon="' + P.esc(u.id) + '">Monitor</button>' +
              '<button class="btn btn-danger btn-sm" data-du="' + P.esc(u.id) + '">Hapus</button>' +
            '</td></tr>';
        }).join('') || '<tr><td colspan="6" class="muted">Belum ada jadwal asesmen.</td></tr>') +
        '</tbody></table></div>' +
      '</div>');

    function openUjianModal(u) {
      const now = Date.now();
      u = u || { mulai: now, selesai: now + 7 * 86400000, durasi: 60, batas: 3, jenisAsesmen: 'Uji Kompetensi', passingGrade: 75, targetPeserta: 'Semua', modeProctoring: 'Ketat', wajibPakta: true, acakSoal: true, acakOpsi: true, suara: true, tampilNilai: true };
      const preOpts = list.filter(function (x) { return x.id !== u.id; }).map(function (x) {
        return '<option value="' + P.esc(x.id) + '" ' + (u.pasanganId === x.id ? 'selected' : '') + '>' + P.esc(x.nama) + '</option>';
      }).join('');

      P.modal({
        wide: true,
        title: u.id ? 'Edit Jadwal Asesmen' : 'Buat Jadwal Asesmen HRD',
        html:
          '<div class="grid2">' +
            '<div class="fg"><label class="label">Nama Asesmen</label><input class="inp" id="u-nama" value="' + P.esc(u.nama || '') + '" placeholder="Mis. Seleksi Staff Gudang Batch 1"></div>' +
            '<div class="fg"><label class="label">Modul Kompetensi</label><select class="sel" id="u-mpl">' + moduls.map(function (m) {
              return '<option value="' + P.esc(m.id) + '" ' + (u.mapel === m.id ? 'selected' : '') + '>' + P.esc(m.nama) + ' (' + m.soal + ' soal)</option>';
            }).join('') + '</select></div>' +
          '</div>' +
          '<div class="grid3">' +
            '<div class="fg"><label class="label">Jenis Asesmen</label><select class="sel" id="u-jenis">' +
              ['Rekrutmen', 'Uji Kompetensi', 'Sertifikasi', 'Pre-Test', 'Post-Test', 'Psikotes'].map(function (j) {
                return '<option ' + (u.jenisAsesmen === j ? 'selected' : '') + '>' + j + '</option>';
              }).join('') + '</select></div>' +
            '<div class="fg"><label class="label">Passing Grade (0 = Pemetaan)</label><input class="inp" id="u-pg" type="number" min="0" max="100" value="' + P.esc(u.passingGrade || 0) + '"></div>' +
            '<div class="fg"><label class="label">Target Peserta</label><select class="sel" id="u-target">' +
              ['Semua', 'Karyawan', 'Kandidat'].map(function (t) {
                return '<option ' + (u.targetPeserta === t ? 'selected' : '') + '>' + t + '</option>';
              }).join('') + '</select></div>' +
          '</div>' +
          '<div class="grid3">' +
            '<div class="fg"><label class="label">Token Akses (kosong = otomatis)</label><input class="inp" id="u-tok" value="' + P.esc(u.token || '') + '"></div>' +
            '<div class="fg"><label class="label">Durasi (Menit)</label><input class="inp" id="u-dur" type="number" min="5" max="600" value="' + P.esc(u.durasi || 60) + '"></div>' +
            '<div class="fg"><label class="label">Mode Proctoring</label><select class="sel" id="u-proc">' +
              ['Ketat', 'Standar', 'Santai'].map(function (p) {
                return '<option ' + (u.modeProctoring === p ? 'selected' : '') + '>' + p + '</option>';
              }).join('') + '</select></div>' +
          '</div>' +
          '<div class="grid2">' +
            '<div class="fg"><label class="label">Tanggal &amp; Jam Mulai</label><input class="inp" id="u-mul" type="datetime-local" value="' + P.toDatetimeLocal(u.mulai) + '"></div>' +
            '<div class="fg"><label class="label">Tanggal &amp; Jam Selesai</label><input class="inp" id="u-sel" type="datetime-local" value="' + P.toDatetimeLocal(u.selesai) + '"></div>' +
          '</div>' +
          '<div class="grid3">' +
            '<div class="fg"><label class="label">Filter Departemen/Batch (koma)</label><input class="inp" id="u-kls" value="' + P.esc(u.kelas || '') + '" placeholder="Kosong = semua"></div>' +
            '<div class="fg"><label class="label">Filter Jabatan/Posisi (koma)</label><input class="inp" id="u-pos" value="' + P.esc(u.posisiJabatan || '') + '" placeholder="Kosong = semua"></div>' +
            '<div class="fg"><label class="label">Pasangan Pre-Test (jika Post-Test)</label><select class="sel" id="u-pair"><option value="">Tidak ada</option>' + preOpts + '</select></div>' +
          '</div>' +
          '<div class="grid4">' +
            '<div class="fg"><label class="label">Batas Pelanggaran</label><input class="inp" id="u-bts" type="number" min="0" max="20" value="' + P.esc(u.batas || 3) + '"></div>' +
            '<div class="fg"><label class="label">Jumlah Soal (0 = semua)</label><input class="inp" id="u-jml" type="number" min="0" value="' + P.esc(u.jumlahSoal || 0) + '"></div>' +
            '<div class="fg"><label class="label">Masa Berlaku Sertifikat (hari)</label><input class="inp" id="u-exp" type="number" min="0" value="' + P.esc(u.masaBerlakuHari || 0) + '"></div>' +
            '<div class="fg"><label class="label">Lokasi / Ruang</label><input class="inp" id="u-ruang" value="' + P.esc(u.ruang || 'Online') + '"></div>' +
          '</div>' +
          '<div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:12px">' +
            '<label><input type="checkbox" id="u-as" ' + (u.acakSoal ? 'checked' : '') + '> Acak Soal</label>' +
            '<label><input type="checkbox" id="u-ao" ' + (u.acakOpsi ? 'checked' : '') + '> Acak Opsi PG</label>' +
            '<label><input type="checkbox" id="u-su" ' + (u.suara ? 'checked' : '') + '> Audio Warning</label>' +
            '<label><input type="checkbox" id="u-pk" ' + (u.wajibPakta ? 'checked' : '') + '> Wajib Pakta Integritas</label>' +
            '<label><input type="checkbox" id="u-tn" ' + (u.tampilNilai ? 'checked' : '') + '> Tampilkan Skor Akhir ke Peserta</label>' +
          '</div>' +
          '<div class="fg"><label class="label">Instruksi Khusus Peserta</label><textarea class="txt" id="u-ins">' + P.esc(u.instruksi || '') + '</textarea></div>',
        footer: '<button class="btn btn-ghost" onclick="PCBT.closeModal()">Batal</button><button class="btn btn-gold" id="u-save">Simpan Jadwal</button>'
      });

      document.getElementById('u-save').onclick = async function () {
        const res = await P.api('ujian.save', {
          ujian: {
            id: u.id || '', nama: document.getElementById('u-nama').value, mapel: document.getElementById('u-mpl').value,
            jenisAsesmen: document.getElementById('u-jenis').value, passingGrade: Number(document.getElementById('u-pg').value || 0),
            targetPeserta: document.getElementById('u-target').value, token: document.getElementById('u-tok').value,
            durasi: Number(document.getElementById('u-dur').value || 60), modeProctoring: document.getElementById('u-proc').value,
            mulai: new Date(document.getElementById('u-mul').value).getTime(),
            selesai: new Date(document.getElementById('u-sel').value).getTime(),
            kelas: document.getElementById('u-kls').value, posisiJabatan: document.getElementById('u-pos').value,
            pasanganId: document.getElementById('u-pair').value, batas: Number(document.getElementById('u-bts').value || 3),
            jumlahSoal: Number(document.getElementById('u-jml').value || 0), masaBerlakuHari: Number(document.getElementById('u-exp').value || 0),
            ruang: document.getElementById('u-ruang').value,
            acakSoal: document.getElementById('u-as').checked, acakOpsi: document.getElementById('u-ao').checked,
            suara: document.getElementById('u-su').checked, wajibPakta: document.getElementById('u-pk').checked,
            tampilNilai: document.getElementById('u-tn').checked, instruksi: document.getElementById('u-ins').value
          }
        });
        P.toast(res.message, res.success ? 'ok' : 'bad');
        if (res.success) { P.closeModal(); pageUjian(); }
      };
    }

    document.getElementById('btn-add-uj').onclick = function () { openUjianModal(); };
    document.querySelectorAll('[data-eu]').forEach(function (b) {
      b.onclick = function () { openUjianModal(list.find(function (x) { return x.id === b.getAttribute('data-eu'); })); };
    });
    document.querySelectorAll('[data-st]').forEach(function (b) {
      b.onclick = async function () {
        const res = await P.api('ujian.status', { id: b.getAttribute('data-id'), status: b.getAttribute('data-st') });
        P.toast(res.message, res.success ? 'ok' : 'bad');
        if (res.success) pageUjian();
      };
    });
    document.querySelectorAll('[data-du]').forEach(function (b) {
      b.onclick = async function () {
        if (!confirm('Hapus jadwal asesmen ini?')) return;
        const res = await P.api('ujian.delete', { id: b.getAttribute('data-du') });
        P.toast(res.message, res.success ? 'ok' : 'bad');
        if (res.success) pageUjian();
      };
    });
    document.querySelectorAll('[data-mon]').forEach(function (b) {
      b.onclick = function () { navigate('monitor', b.getAttribute('data-mon')); };
    });
  }

  // =========================================================================
  // 6. KOREKSI STUDI KASUS / ESSAY & REKOMENDASI HR
  // =========================================================================
  async function pageKoreksi() {
    setBody('Koreksi Studi Kasus & Essay', loadingHtml('Memuat asesmen...'));
    const ru = await P.api('ujian.list', {});
    const list = (ru && ru.data) || [];
    if (!list.length) return setBody('Koreksi Studi Kasus & Essay', '<div class="card"><p class="muted">Belum ada jadwal asesmen.</p></div>');

    let curId = list[0].id;
    setBody('Koreksi Studi Kasus & Essay',
      '<div class="card" style="margin-bottom:16px"><div class="card-hd">' +
        '<select class="sel" id="kor-uj" style="min-width:280px">' + list.map(function (u) {
          return '<option value="' + P.esc(u.id) + '">' + P.esc(u.nama) + '</option>';
        }).join('') + '</select>' +
        '<span class="tiny muted">Penilaian jawaban uraian &amp; penetapan Rekomendasi HR</span>' +
      '</div></div><div id="kor-body"></div>');

    async function loadKor() {
      const box = document.getElementById('kor-body');
      box.innerHTML = loadingHtml('Memuat jawaban peserta...');
      const r = await P.api('koreksi.list', { id: curId });
      if (!r.success) { box.innerHTML = '<div class="card"><p>' + P.esc(r.message) + '</p></div>'; return; }
      const d = r.data;
      if (!d.peserta.length) { box.innerHTML = '<div class="card"><p class="muted">Tidak ada jawaban Essay/Studi Kasus yang menunggu koreksi pada sesi ini.</p></div>'; return; }
      const soalMap = {}; (d.soal || []).forEach(function (s) { soalMap[s.id] = s; });

      box.innerHTML = d.peserta.map(function (p) {
        return '<div class="card" style="margin-bottom:14px">' +
          '<div class="card-hd">' +
            '<div><b>' + P.esc(p.nama) + '</b> <span class="tiny muted">(' + P.esc(p.nis) + ' · ' + P.esc(p.kelas || '-') + (p.jabatan ? ' · ' + P.esc(p.jabatan) : '') + ')</span></div>' +
            '<div style="display:flex;gap:8px;align-items:center">' + P.badgeStatusKelulusan(p.statusKelulusan || p.status) +
              '<span>Skor Total: <b>' + P.fmtNum(p.nilai) + '</b></span></div>' +
          '</div>' +
          p.items.map(function (it) {
            const q = soalMap[it.id] || {};
            return '<div style="background:var(--s-low);padding:14px;border-radius:16px;margin-bottom:10px">' +
              '<div class="tiny muted"><b>[' + P.esc(q.dimensi || 'Kompetensi') + ']</b> Maks: ' + (q.maks || 0) + (q.rubrik ? ' · Rubrik: ' + P.esc(q.rubrik) : '') + '</div>' +
              '<p style="margin:6px 0;font-weight:600">' + P.esc(q.q || '') + '</p>' +
              '<div style="background:#fff;padding:10px 12px;border-radius:10px;border:1px solid var(--line);white-space:pre-wrap;margin-bottom:10px">' + P.esc(it.jawab || '(tidak dijawab)') + '</div>' +
              '<div class="grid2">' +
                '<div><label class="label">Skor (0–' + (q.maks || 0) + ')</label><input class="inp" type="number" min="0" max="' + (q.maks || 0) + '" step="0.5" data-ks="' + P.esc(p.h) + ':' + P.esc(it.id) + '" value="' + (it.skor !== null ? it.skor : '') + '"></div>' +
                '<div><label class="label">Catatan / Feedback Assessor</label><input class="inp" data-kf="' + P.esc(p.h) + ':' + P.esc(it.id) + '" value="' + P.esc(it.fb || '') + '"></div>' +
              '</div></div>';
          }).join('') +
          '<div class="grid2" style="margin-top:10px">' +
            '<div><label class="label">Rekomendasi HR</label><select class="sel" data-krek="' + P.esc(p.h) + '">' +
              ['', 'Direkomendasikan', 'Dipertimbangkan', 'Tidak Direkomendasikan', 'Kompeten', 'Perlu Pelatihan', 'Siap Promosi'].map(function (rk) {
                return '<option value="' + rk + '" ' + (p.rekomendasiHR === rk ? 'selected' : '') + '>' + (rk || '(Otomatis sesuai Passing Grade)') + '</option>';
              }).join('') + '</select></div>' +
            '<div><label class="label">Catatan Umum Assessor</label><input class="inp" data-kcat="' + P.esc(p.h) + '" value="' + P.esc(p.catatan || '') + '"></div>' +
          '</div>' +
          '<div style="margin-top:12px;text-align:right"><button class="btn btn-gold btn-sm" data-ksave="' + P.esc(p.h) + '">Simpan Penilaian</button></div>' +
        '</div>';
      }).join('');

      box.querySelectorAll('[data-ksave]').forEach(function (b) {
        b.onclick = async function () {
          const hId = b.getAttribute('data-ksave');
          const skor = {}, fb = {};
          box.querySelectorAll('[data-ks^="' + hId + ':"]').forEach(function (el) {
            const qid = el.getAttribute('data-ks').split(':')[1];
            skor[qid] = el.value === '' ? null : Number(el.value);
          });
          box.querySelectorAll('[data-kf^="' + hId + ':"]').forEach(function (el) {
            const qid = el.getAttribute('data-kf').split(':')[1];
            fb[qid] = el.value;
          });
          const rek = box.querySelector('[data-krek="' + hId + '"]').value;
          const cat = box.querySelector('[data-kcat="' + hId + '"]').value;
          const res = await P.api('koreksi.save', { h: hId, skor: skor, fb: fb, catatan: cat, rekomendasi: rek });
          P.toast(res.message, res.success ? 'ok' : 'bad');
          if (res.success) loadKor();
        };
      });
    }

    document.getElementById('kor-uj').onchange = function (e) { curId = e.target.value; loadKor(); };
    loadKor();
  }

  // =========================================================================
  // 7. HASIL, ANALITIK KOMPETENSI & PRE-POST TEST
  // =========================================================================
  async function pageHasil(fresh) {
    setBody('Hasil & Analitik HR', loadingHtml('Menghitung statistik & profil kompetensi...'));
    const [ru, rs, rk, rrek] = await Promise.all([
      P.api('ujian.list', {}), P.api('lap.stats', { _fresh: !!fresh }),
      P.api('lap.kompetensi', {}), P.api('lap.rekap', {})
    ]);
    const ujians = (ru && ru.data) || [];
    const st = (rs && rs.data) || {}, ring = st.ringkas || {};
    const komp = (rk && rk.data) || { dimensi: [], departemen: [] };
    const rekap = (rrek && rrek.data) || [];
    const postTests = ujians.filter(function (u) { return u.pasanganId; });

    setBody('Hasil & Analitik HR',
      '<div class="grid4" style="margin-bottom:16px">' +
        '<div class="card kpi"><span class="label">Total Peserta</span><span class="val">' + (ring.peserta || 0) + '</span><span class="sub">' + (ring.dinilai || 0) + ' selesai dinilai</span></div>' +
        '<div class="card kpi"><span class="label">Rata-rata / Median</span><span class="val">' + P.fmtNum(ring.rata) + ' / ' + P.fmtNum(ring.median) + '</span><span class="sub">Min ' + P.fmtNum(ring.terendah) + ' · Max ' + P.fmtNum(ring.tertinggi) + '</span></div>' +
        '<div class="card kpi"><span class="label">Pass Rate (Lulus PG)</span><span class="val" style="color:var(--ok)">' + (ring.passRate !== null && ring.passRate !== undefined ? P.fmtNum(ring.passRate) + '%' : '—') + '</span><span class="sub">' + (ring.menunggu || 0) + ' menunggu review</span></div>' +
        '<div class="card kpi"><span class="label">Pelanggaran / DQ</span><span class="val" style="color:var(--bad)">' + (ring.totalPelanggaran || 0) + ' / ' + (ring.dq || 0) + '</span><span class="sub">Total kejadian integritas</span></div>' +
      '</div>' +
      '<div class="grid2" style="margin-bottom:16px">' +
        '<div class="card">' +
          '<div class="card-hd"><h4>Skill Gap per Dimensi Kompetensi</h4><span class="tiny muted">Urut terendah → tertinggi</span></div>' +
          (komp.dimensi.length ? komp.dimensi.map(function (d) {
            return '<div class="prog-row"><span style="width:165px;font-size:13px">' + P.esc(d.dimensi) + '</span>' +
              '<div class="prog-track"><div class="prog-fill" style="width:' + Math.min(100, d.rataPersen) + '%;background:' + (d.rataPersen < 65 ? 'var(--bad)' : 'var(--forest)') + '"></div></div>' +
              '<b style="width:52px;text-align:right">' + P.fmtNum(d.rataPersen) + '%</b></div>';
          }).join('') : '<p class="muted">Belum ada data skor dimensi kompetensi.</p>') +
        '</div>' +
        '<div class="card">' +
          '<div class="card-hd"><h4>Rekap per Departemen / Batch</h4></div>' +
          '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Departemen</th><th>Peserta</th><th>Rata-rata</th><th>Pass Rate</th></tr></thead><tbody>' +
          (komp.departemen.map(function (d) {
            return '<tr><td><b>' + P.esc(d.departemen) + '</b></td><td>' + d.peserta + '</td><td><b>' + P.fmtNum(d.rataNilai) + '</b></td><td>' + (d.passRate !== null ? P.fmtNum(d.passRate) + '%' : '-') + '</td></tr>';
          }).join('') || '<tr><td colspan="4" class="muted">Belum ada data.</td></tr>') +
          '</tbody></table></div>' +
        '</div>' +
      '</div>' +
      (postTests.length ?
        '<div class="card" style="margin-bottom:16px"><div class="card-hd"><h4>Efektivitas Training (Pre-Test vs Post-Test)</h4>' +
          '<select class="sel" id="pp-sel" style="width:280px">' + postTests.map(function (u) {
            return '<option value="' + P.esc(u.id) + '">' + P.esc(u.nama) + '</option>';
          }).join('') + '</select></div><div id="pp-body"></div></div>' : '') +
      '<div class="card">' +
        '<div class="card-hd"><h4>Rekap Hasil Individual</h4>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<input class="inp" id="rek-q" placeholder="Cari nama / NIK / jabatan..." style="width:220px">' +
            '<button class="btn btn-gold btn-sm" id="btn-exp-rekap"><span class="ms">download</span>Export Excel/CSV</button>' +
          '</div>' +
        '</div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Peserta</th><th>Asesmen</th><th>Skor</th><th>Kelulusan</th><th>Rekomendasi HR</th><th>Detail</th></tr></thead><tbody id="rek-rows"></tbody></table></div>' +
      '</div>');

    function renderRekapRows(filter) {
      const q = (filter || '').toLowerCase();
      const rows = rekap.filter(function (r) {
        return !q || (r.nama + ' ' + r.nis + ' ' + r.departemen + ' ' + r.jabatan + ' ' + r.namaUjian).toLowerCase().indexOf(q) > -1;
      });
      document.getElementById('rek-rows').innerHTML = rows.slice(0, 300).map(function (r) {
        return '<tr>' +
          '<td><b>' + P.esc(r.nama) + '</b><div class="tiny muted">' + P.esc(r.nis) + ' · ' + P.esc(r.departemen || '-') + (r.jabatan ? ' · ' + P.esc(r.jabatan) : '') + '</div></td>' +
          '<td>' + P.esc(r.namaUjian) + '<div class="tiny muted">' + P.esc(r.jenisAsesmen) + '</div></td>' +
          '<td><b>' + P.fmtNum(r.nilai) + '</b><div class="tiny muted">' + r.viol + ' pelanggaran</div></td>' +
          '<td>' + P.badgeStatusKelulusan(r.statusKelulusan || r.status) + '</td>' +
          '<td>' + P.esc(r.rekomendasiHR || '-') + '</td>' +
          '<td><button class="btn btn-ghost btn-sm" data-det="' + P.esc(r.h) + '">Rincian</button></td>' +
        '</tr>';
      }).join('') || '<tr><td colspan="6" class="muted">Tidak ada data hasil.</td></tr>';

      document.querySelectorAll('[data-det]').forEach(function (b) {
        b.onclick = async function () {
          const rd = await P.api('hasil.detail', { h: b.getAttribute('data-det') });
          if (!rd.success) return P.toast(rd.message, 'bad');
          const x = rd.data, hs = x.hasil, sk = hs.skorKompetensi || {};
          P.modal({
            wide: true,
            title: 'Detail Hasil — ' + hs.nama,
            html:
              '<div class="grid3" style="margin-bottom:14px">' +
                '<div><span class="label">NIK / ID</span><b>' + P.esc(hs.nis) + '</b></div>' +
                '<div><span class="label">Skor Akhir</span><b>' + P.fmtNum(hs.nilai) + '</b> (' + P.esc(hs.statusKelulusan || hs.status) + ')</div>' +
                '<div><span class="label">Rekomendasi HR</span><b>' + P.esc(hs.rekomendasiHR || '-') + '</b></div>' +
              '</div>' +
              (Object.keys(sk).length ? '<div style="margin-bottom:14px"><span class="label">Skor Per Dimensi Kompetensi</span>' +
                Object.keys(sk).map(function (k) { return '<span class="badge b-neu" style="margin:2px">' + P.esc(k) + ': ' + P.fmtNum(sk[k].persen) + '%</span>'; }).join('') + '</div>' : '') +
              '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Tipe</th><th>Dimensi</th><th>Jawaban</th><th>Skor</th></tr></thead><tbody>' +
              x.soal.map(function (s) {
                return '<tr><td>' + s.no + '</td><td>' + P.esc(s.tipe) + '</td><td>' + P.esc(s.dimensi || '-') + '</td><td>' + P.esc(s.jawab || '-') + '</td><td>' + (s.skor !== null ? s.skor : '-') + '/' + s.bobot + '</td></tr>';
              }).join('') + '</tbody></table></div>'
          });
        };
      });
    }

    renderRekapRows('');
    document.getElementById('rek-q').oninput = function (e) { renderRekapRows(e.target.value); };
    document.getElementById('btn-exp-rekap').onclick = function () {
      const hdr = ['ID_Hasil', 'Nama', 'NIK_ID', 'Tipe', 'Departemen', 'Jabatan', 'Asesmen', 'Jenis', 'Skor_Akhir', 'Status_Kelulusan', 'Rekomendasi_HR', 'Pelanggaran', 'Waktu_Submit'];
      const rows = rekap.map(function (r) {
        return [r.h, r.nama, r.nis, r.tipePeserta, r.departemen, r.jabatan, r.namaUjian, r.jenisAsesmen, r.nilai, r.statusKelulusan || r.status, r.rekomendasiHR, r.viol, P.fmtTgl(r.submit)];
      });
      P.downloadXlsxOrCsv('Rekap-Asesmen-HRD', hdr, rows);
    };

    if (postTests.length) {
      async function loadPP(id) {
        const rp = await P.api('lap.prepost', { id: id });
        const box = document.getElementById('pp-body');
        if (!rp.success || !box) return;
        const d = rp.data, rg = d.ringkas || {};
        box.innerHTML =
          '<p class="tiny muted" style="margin-bottom:10px">Rata-rata Pre: <b>' + P.fmtNum(rg.rataPre) + '</b> → Post: <b>' + P.fmtNum(rg.rataPost) +
          '</b> · Rata-rata Delta: <b style="color:var(--ok)">+' + P.fmtNum(rg.rataDelta) + '</b> (' + rg.meningkat + '/' + rg.berpasangan + ' meningkat)</p>' +
          '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Karyawan</th><th>Departemen</th><th>Pre-Test</th><th>Post-Test</th><th>Delta</th></tr></thead><tbody>' +
          d.rows.map(function (r) {
            return '<tr><td><b>' + P.esc(r.nama) + '</b></td><td>' + P.esc(r.departemen || '-') + '</td><td>' + P.fmtNum(r.pre) + '</td><td>' + P.fmtNum(r.post) + '</td>' +
              '<td><b style="color:' + (r.delta > 0 ? 'var(--ok)' : r.delta < 0 ? 'var(--bad)' : 'var(--ink)') + '">' + (r.delta !== null ? (r.delta > 0 ? '+' : '') + P.fmtNum(r.delta) : '-') + '</b></td></tr>';
          }).join('') + '</tbody></table></div>';
      }
      document.getElementById('pp-sel').onchange = function (e) { loadPP(e.target.value); };
      loadPP(postTests[0].id);
    }
  }

  // =========================================================================
  // 8. LOG PELANGGARAN
  // =========================================================================
  async function pageLog() {
    setBody('Log Pelanggaran Integritas', loadingHtml('Memuat log pelanggaran...'));
    const r = await P.api('log.list', {});
    const rows = (r && r.data) || [];
    setBody('Log Pelanggaran Integritas',
      '<div class="card"><div class="card-hd"><h4>Riwayat Pelanggaran Sesi Asesmen</h4><span class="tiny muted">' + rows.length + ' catatan terbaru</span></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Waktu</th><th>Peserta</th><th>Asesmen</th><th>Jenis Pelanggaran</th><th>Ke-</th><th>Audio</th></tr></thead><tbody>' +
      (rows.slice(0, 300).map(function (l) {
        return '<tr><td class="tiny">' + P.fmtTgl(l.waktu) + '</td><td><b>' + P.esc(l.nama) + '</b><div class="tiny muted">' + P.esc(l.nis) + ' · ' + P.esc(l.kelas || '-') + '</div></td>' +
          '<td>' + P.esc(l.namaUjian) + '</td><td><span class="badge b-warn">' + P.esc(l.jenis) + '</span></td><td><b>' + l.ke + '</b></td><td>' + P.esc(l.audio) + '</td></tr>';
      }).join('') || '<tr><td colspan="6" class="muted">Belum ada catatan pelanggaran.</td></tr>') +
      '</tbody></table></div></div>');
  }

  // =========================================================================
  // 9. MANAJEMEN KARYAWAN, KANDIDAT & STAF HR
  // =========================================================================
  async function pageUsers() {
    setBody('Karyawan, Kandidat & Staf HR', loadingHtml('Memuat direktori SDM...'));
    const r = await P.api('users.list', {});
    const all = (r && r.data) || [];
    let filterTipe = '', qText = '';

    setBody('Karyawan, Kandidat & Staf HR',
      '<div class="card">' +
        '<div class="card-hd">' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<input class="inp" id="u-q" placeholder="Cari nama / NIK / departemen..." style="width:230px">' +
            '<select class="sel" id="u-ft" style="width:160px"><option value="">Semua Kategori</option><option value="Karyawan">Karyawan</option><option value="Kandidat">Kandidat</option><option value="Staf">HR Admin / Assessor</option></select>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button class="btn btn-ghost btn-sm" id="btn-imp-usr"><span class="ms">upload_file</span>Import Massal</button>' +
            '<button class="btn btn-gold btn-sm" id="btn-add-usr"><span class="ms">person_add</span>Tambah Pengguna</button>' +
          '</div>' +
        '</div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nama</th><th>Peran / Kategori</th><th>NIK / ID</th><th>Departemen &amp; Jabatan</th><th>Kontak</th><th>Status</th><th>Aksi</th></tr></thead><tbody id="usr-rows"></tbody></table></div>' +
      '</div>');

    function renderRows() {
      const q = qText.toLowerCase();
      const rows = all.filter(function (u) {
        if (filterTipe && u.tipePeserta !== filterTipe) return false;
        if (q && (u.nama + ' ' + u.nis + ' ' + u.departemen + ' ' + u.jabatan + ' ' + u.email).toLowerCase().indexOf(q) === -1) return false;
        return true;
      });
      const tb = document.getElementById('usr-rows');
      tb.innerHTML = rows.slice(0, 300).map(function (u) {
        return '<tr>' +
          '<td><b>' + P.esc(u.nama) + '</b><div class="tiny muted">' + P.esc(u.lokasi || '') + '</div></td>' +
          '<td><span class="badge ' + (u.tipePeserta === 'Kandidat' ? 'b-gold' : u.tipePeserta === 'Staf' ? 'b-ok' : 'b-neu') + '">' + P.esc(u.tipePeserta === 'Staf' ? u.roleLabel : u.tipePeserta) + '</span></td>' +
          '<td><code>' + P.esc(u.nis || '-') + '</code></td>' +
          '<td>' + P.esc(u.departemen || '-') + '<div class="tiny muted">' + P.esc(u.jabatan || '-') + '</div></td>' +
          '<td class="tiny">' + P.esc(u.wa || '-') + '<div class="muted">' + P.esc(u.email || '-') + '</div></td>' +
          '<td><span class="badge ' + (u.aktif ? 'b-ok' : 'b-bad') + '">' + (u.aktif ? 'Aktif' : 'Nonaktif') + '</span></td>' +
          '<td style="display:flex;gap:5px;flex-wrap:wrap">' +
            '<button class="btn btn-ghost btn-sm" data-eu="' + P.esc(u.id) + '">Edit</button>' +
            (!P.isPeserta(u.role) ? '<button class="btn btn-ghost btn-sm" data-rs="' + P.esc(u.id) + '">Reset Sandi</button>' : '') +
            '<button class="btn btn-ghost btn-sm" data-tg="' + P.esc(u.id) + '" data-a="' + (u.aktif ? '0' : '1') + '">' + (u.aktif ? 'Nonaktifkan' : 'Aktifkan') + '</button>' +
          '</td></tr>';
      }).join('') || '<tr><td colspan="7" class="muted">Tidak ada data pengguna.</td></tr>';

      tb.querySelectorAll('[data-eu]').forEach(function (b) {
        b.onclick = function () { openUserModal(all.find(function (x) { return x.id === b.getAttribute('data-eu'); })); };
      });
      tb.querySelectorAll('[data-tg]').forEach(function (b) {
        b.onclick = async function () {
          const res = await P.api('users.toggle', { id: b.getAttribute('data-tg'), aktif: b.getAttribute('data-a') === '1' });
          P.toast(res.message, res.success ? 'ok' : 'bad');
          if (res.success) pageUsers();
        };
      });
      tb.querySelectorAll('[data-rs]').forEach(function (b) {
        b.onclick = async function () {
          if (!confirm('Buat ulang sandi staf ini?')) return;
          const res = await P.api('users.resetSandi', { id: b.getAttribute('data-rs') });
          if (res.success) alert('Sandi baru: ' + res.data.sandi + '\nCatat sekarang (hanya tampil sekali).');
          else P.toast(res.message, 'bad');
        };
      });
    }

    function openUserModal(u) {
      u = u || { role: 'Peserta', tipePeserta: 'Karyawan' };
      P.modal({
        title: u.id ? 'Edit Pengguna' : 'Tambah Karyawan / Kandidat / Staf',
        html:
          '<div class="grid2">' +
            '<div class="fg"><label class="label">Peran Sistem</label><select class="sel" id="us-role">' +
              ['Peserta', 'Assessor', 'HR Admin'].map(function (rl) {
                const cur = u.role === 'Siswa' ? 'Peserta' : u.role === 'Guru' ? 'Assessor' : u.role === 'Admin' ? 'HR Admin' : u.role;
                return '<option ' + (cur === rl ? 'selected' : '') + '>' + rl + '</option>';
              }).join('') + '</select></div>' +
            '<div class="fg"><label class="label">Kategori Peserta</label><select class="sel" id="us-tipe">' +
              ['Karyawan', 'Kandidat'].map(function (tp) {
                return '<option ' + (u.tipePeserta === tp ? 'selected' : '') + '>' + tp + '</option>';
              }).join('') + '</select></div>' +
          '</div>' +
          '<div class="grid2">' +
            '<div class="fg"><label class="label">Nama Lengkap</label><input class="inp" id="us-nama" value="' + P.esc(u.nama || '') + '"></div>' +
            '<div class="fg"><label class="label">NIK / ID Kandidat</label><input class="inp" id="us-nis" value="' + P.esc(u.nis || '') + '"></div>' +
          '</div>' +
          '<div class="grid2">' +
            '<div class="fg"><label class="label">Departemen / Batch</label><input class="inp" id="us-dept" value="' + P.esc(u.departemen || u.kelas || '') + '"></div>' +
            '<div class="fg"><label class="label">Jabatan / Posisi Dilamar</label><input class="inp" id="us-jab" value="' + P.esc(u.jabatan || '') + '"></div>' +
          '</div>' +
          '<div class="grid3">' +
            '<div class="fg"><label class="label">Lokasi / Cabang</label><input class="inp" id="us-lok" value="' + P.esc(u.lokasi || '') + '"></div>' +
            '<div class="fg"><label class="label">No. WhatsApp</label><input class="inp" id="us-wa" value="' + P.esc(u.wa || '') + '" placeholder="0812..."></div>' +
            '<div class="fg"><label class="label">Email</label><input class="inp" id="us-em" type="email" value="' + P.esc(u.email || '') + '"></div>' +
          '</div>',
        footer: '<button class="btn btn-ghost" onclick="PCBT.closeModal()">Batal</button><button class="btn btn-gold" id="us-save">Simpan</button>'
      });
      document.getElementById('us-save').onclick = async function () {
        const res = await P.api('users.save', {
          user: {
            id: u.id || '', role: document.getElementById('us-role').value, tipePeserta: document.getElementById('us-tipe').value,
            nama: document.getElementById('us-nama').value, nis: document.getElementById('us-nis').value,
            departemen: document.getElementById('us-dept').value, jabatan: document.getElementById('us-jab').value,
            lokasi: document.getElementById('us-lok').value, wa: document.getElementById('us-wa').value,
            email: document.getElementById('us-em').value
          }
        });
        if (res.success && res.data && res.data.sandi) alert('Akun staf dibuat! Sandi awal: ' + res.data.sandi);
        P.toast(res.message, res.success ? 'ok' : 'bad');
        if (res.success) { P.closeModal(); pageUsers(); }
      };
    }

    document.getElementById('u-q').oninput = function (e) { qText = e.target.value; renderRows(); };
    document.getElementById('u-ft').onchange = function (e) { filterTipe = e.target.value; renderRows(); };
    document.getElementById('btn-add-usr').onclick = function () { openUserModal(); };
    document.getElementById('btn-imp-usr').onclick = function () {
      P.modal({
        title: 'Import Massal Karyawan / Kandidat',
        html:
          '<p class="tiny muted" style="margin-bottom:10px">Kolom: <code>Nama</code>, <code>NIK</code> (atau <code>ID_Kandidat</code>), <code>Tipe_Peserta</code> (Karyawan/Kandidat), <code>Departemen</code>, <code>Jabatan</code>, <code>Lokasi</code>, <code>No_WA</code>, <code>Email</code>.</p>' +
          '<div class="fg"><label class="label">File (.xlsx / .csv)</label><input type="file" class="inp" id="iu-file" accept=".xlsx,.xls,.csv"></div>' +
          '<div class="fg"><label class="label">Default Tipe Peserta (jika kolom kosong)</label><select class="sel" id="iu-def"><option>Karyawan</option><option>Kandidat</option></select></div>' +
          '<div id="iu-log" class="tiny"></div>',
        footer: '<button class="btn btn-ghost" id="iu-tpl">Unduh Template CSV</button><button class="btn btn-gold" id="iu-run">Import Sekarang</button>'
      });
      document.getElementById('iu-tpl').onclick = function () {
        P.downloadCsv('Template-Peserta-HRD.csv',
          ['Nama', 'NIK', 'Tipe_Peserta', 'Departemen', 'Jabatan', 'Lokasi', 'No_WA', 'Email'],
          [
            ['Budi Santoso', 'EMP202610', 'Karyawan', 'Operasional', 'Supervisor', 'Jakarta', '081234567890', 'budi@company.com'],
            ['Sari Melati', 'KND202610', 'Kandidat', 'Rekrutmen IT', 'Backend Engineer', 'Remote', '081298765432', 'sari@mail.com']
          ]);
      };
      document.getElementById('iu-run').onclick = async function () {
        const f = document.getElementById('iu-file').files[0];
        if (!f) return P.toast('Pilih file terlebih dahulu.', 'warn');
        try {
          const rows = await P.parseSpreadsheetFile(f);
          const res = await P.api('users.import', { rows: rows, defaultTipe: document.getElementById('iu-def').value });
          P.toast(res.message, res.success ? 'ok' : 'bad');
          if (res.success && res.data) {
            document.getElementById('iu-log').innerHTML = 'Baru: <b>' + res.data.baru + '</b> · Diperbarui: <b>' + res.data.diperbarui + '</b> · Gagal: <b>' + res.data.gagal.length + '</b>';
            pageUsers();
          }
        } catch (e) { P.toast(e.message, 'bad'); }
      };
    };
    renderRows();
  }

  // =========================================================================
  // 10. TALENT POOL (CRM) & WA BLAST
  // =========================================================================
  async function pageCrm() {
    setBody('Talent Pool & WA Blast', loadingHtml('Memuat data Talent Pool...'));
    const [rs, rl, rb] = await Promise.all([P.api('crm.stats', {}), P.api('crm.list', { per: 50 }), P.api('wa.blastList', {})]);
    const st = (rs && rs.data) || {}, list = (rl && rl.data && rl.data.rows) || [], blasts = (rb && rb.data) || [];

    setBody('Talent Pool & WA Blast',
      '<div class="grid4" style="margin-bottom:16px">' +
        '<div class="card kpi"><span class="label">Total Kontak</span><span class="val">' + (st.total || 0) + '</span><span class="sub">Karyawan: ' + ((st.segmen && st.segmen.Karyawan) || 0) + ' · Kandidat: ' + ((st.segmen && st.segmen.Kandidat) || 0) + '</span></div>' +
        '<div class="card kpi"><span class="label">WA Valid / Terdaftar</span><span class="val">' + (st.waValid || 0) + ' / ' + (st.waTerdaftar || 0) + '</span><span class="sub">' + (st.belumCekWA || 0) + ' belum dicek</span></div>' +
        '<div class="card kpi"><span class="label">Email Valid</span><span class="val">' + (st.emailValid || 0) + '</span><span class="sub">Siap undangan email</span></div>' +
        '<div class="card kpi"><span class="label">Aksi Cepat</span><div style="display:flex;gap:8px;margin-top:6px"><button class="btn btn-ghost btn-sm" id="crm-sync">Sinkron</button><button class="btn btn-gold btn-sm" id="crm-blast">Buat Blast WA</button></div></div>' +
      '</div>' +
      '<div class="card" style="margin-bottom:16px">' +
        '<div class="card-hd"><h4>Daftar Kontak Talent Pool</h4><span class="tiny muted">Klik "Log" untuk mencatat riwayat interview / follow-up</span></div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nama</th><th>Segmen</th><th>Departemen / Jabatan</th><th>No. WA</th><th>Tag</th><th>Aksi</th></tr></thead><tbody>' +
        (list.map(function (k) {
          return '<tr><td><b>' + P.esc(k.nama) + '</b><div class="tiny muted">' + P.esc(k.email || '-') + '</div></td>' +
            '<td><span class="badge b-neu">' + P.esc(k.segmen) + '</span></td>' +
            '<td>' + P.esc(k.departemen || '-') + '<div class="tiny muted">' + P.esc(k.jabatan || '-') + '</div></td>' +
            '<td>' + P.esc(k.wa || '-') + (k.statusWA ? ' <span class="tiny muted">(' + P.esc(k.statusWA) + ')</span>' : '') + '</td>' +
            '<td>' + P.esc(k.tag || '-') + '</td>' +
            '<td><button class="btn btn-ghost btn-sm" data-int="' + P.esc(k.id) + '">Log HR</button></td></tr>';
        }).join('') || '<tr><td colspan="6" class="muted">Belum ada kontak. Klik Sinkron untuk menarik data Users.</td></tr>') +
        '</tbody></table></div>' +
      '</div>' +
      '<div class="card"><div class="card-hd"><h4>Riwayat WA Blast</h4></div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Judul</th><th>Sasaran</th><th>Progress</th><th>Status</th></tr></thead><tbody>' +
        (blasts.map(function (b) {
          return '<tr><td><b>' + P.esc(b.judul) + '</b></td><td>' + P.esc(b.sasaran || '-') + '</td><td>' + b.terkirim + '/' + b.total + ' (' + b.persen + '%)</td><td><span class="badge b-neu">' + P.esc(b.status) + '</span></td></tr>';
        }).join('') || '<tr><td colspan="4" class="muted">Belum ada blast WA.</td></tr>') +
        '</tbody></table></div></div>');

    document.getElementById('crm-sync').onclick = async function () {
      const res = await P.api('crm.sync', {});
      P.toast(res.message, res.success ? 'ok' : 'bad');
      if (res.success) pageCrm();
    };
    document.querySelectorAll('[data-int]').forEach(function (b) {
      b.onclick = async function () {
        const note = prompt('Catat interaksi HR (mis. "Lolos tahap 1, jadwalkan interview user"):');
        if (!note) return;
        const res = await P.api('crm.interaksi', { kontakId: b.getAttribute('data-int'), kanal: 'Interview HR', ringkasan: note });
        P.toast(res.message, res.success ? 'ok' : 'bad');
      };
    });
    document.getElementById('crm-blast').onclick = function () {
      P.modal({
        title: 'Buat Blast Undangan / Pengumuman WA',
        html:
          '<div class="fg"><label class="label">Judul Kampanye</label><input class="inp" id="bl-jdl" placeholder="Undangan Asesmen Batch Januari"></div>' +
          '<div class="grid2"><div class="fg"><label class="label">Segmen Sasaran</label><select class="sel" id="bl-seg"><option value="Kandidat">Kandidat</option><option value="Karyawan">Karyawan</option><option value="">Semua</option></select></div>' +
          '<div class="fg"><label class="label">Ukuran Batch</label><select class="sel" id="bl-sz"><option value="20">20 / batch</option><option value="10">10 / batch</option><option value="50">50 / batch</option></select></div></div>' +
          '<div class="fg"><label class="label">Isi Pesan (placeholder: {nama}, {institusi}, {link})</label><textarea class="txt" id="bl-msg" rows="4">Yth. {nama}, mohon mengikuti asesmen HRD {institusi} melalui tautan {link}.</textarea></div>',
        footer: '<button class="btn btn-ghost" onclick="PCBT.closeModal()">Batal</button><button class="btn btn-gold" id="bl-send">Kirim ke Antrean</button>'
      });
      document.getElementById('bl-send').onclick = async function () {
        const aud = await P.api('wa.audience', { segmen: document.getElementById('bl-seg').value });
        if (!aud.success) return P.toast(aud.message, 'bad');
        const pen = (aud.data.rows || []).filter(function (x) { return x.valid && !x.ganda && !x.optOut; });
        const res = await P.api('wa.blastCreate', {
          judul: document.getElementById('bl-jdl').value, pesan: document.getElementById('bl-msg').value,
          sasaran: document.getElementById('bl-seg').value || 'Semua', ukuranBatch: Number(document.getElementById('bl-sz').value),
          penerima: pen
        });
        P.toast(res.message, res.success ? 'ok' : 'bad');
        if (res.success) { P.closeModal(); pageCrm(); }
      };
    };
  }

  // =========================================================================
  // 11. NOTIFIKASI WA & EMAIL
  // =========================================================================
  async function pageNotif() {
    setBody('Notifikasi WA & Email', loadingHtml('Memuat konfigurasi notifikasi...'));
    const [rc, rq] = await Promise.all([P.api('notif.config', {}), P.api('notif.queue', {})]);
    const c = (rc && rc.data) || {}, q = (rq && rq.data) || { rows: [], ringkas: {} };

    setBody('Notifikasi WA & Email',
      '<div class="grid2" style="margin-bottom:16px">' +
        '<div class="card">' +
          '<div class="card-hd"><h4>Konfigurasi Kanal</h4><span class="tiny muted">Sisa kuota email harian: <b>' + (c.emailSisa !== null ? c.emailSisa : '-') + '</b></span></div>' +
          '<div class="fg"><label><input type="checkbox" id="nf-wa" ' + (c.waAktif ? 'checked' : '') + '> Aktifkan WhatsApp (Fonnte)</label></div>' +
          '<div class="fg"><label><input type="checkbox" id="nf-em" ' + (c.emailAktif ? 'checked' : '') + '> Aktifkan Email Otomatis</label></div>' +
          '<div class="fg"><label class="label">Token Fonnte (' + (c.tokenAda ? 'Terisi: ' + P.esc(c.token) : 'Belum diisi') + ')</label><input class="inp" id="nf-tok" placeholder="Kosongkan jika tidak mengubah token"></div>' +
          '<div class="grid2"><div class="fg"><label class="label">Nama Pengirim Email</label><input class="inp" id="nf-snd" value="' + P.esc(c.namaPengirim || 'ProctorHRD') + '"></div>' +
          '<div class="fg"><label class="label">Jeda WA (detik)</label><input class="inp" id="nf-jeda" value="' + P.esc(c.jeda || '5') + '"></div></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button class="btn btn-gold btn-sm" id="nf-save">Simpan Konfigurasi</button>' +
            '<button class="btn btn-ghost btn-sm" id="nf-test-wa">Tes Kirim WA</button>' +
            '<button class="btn btn-ghost btn-sm" id="nf-test-em">Tes Kirim Email</button>' +
          '</div>' +
        '</div>' +
        '<div class="card">' +
          '<div class="card-hd"><h4>Antrean Notifikasi</h4><button class="btn btn-forest btn-sm" id="nf-proc">Proses Antrean Sekarang</button></div>' +
          '<p class="tiny muted" style="margin-bottom:10px">Antri: <b>' + (q.ringkas.Antri || 0) + '</b> · Terkirim: <b>' + (q.ringkas.Terkirim || 0) + '</b> · Gagal: <b>' + (q.ringkas.Gagal || 0) + '</b></p>' +
          '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Kanal</th><th>Tujuan</th><th>Event</th><th>Status</th></tr></thead><tbody>' +
          (q.rows.slice(0, 12).map(function (r) {
            return '<tr><td>' + P.esc(r.kanal) + '</td><td class="tiny">' + P.esc(r.tujuan) + '</td><td class="tiny">' + P.esc(r.event) + '</td><td><span class="badge b-neu">' + P.esc(r.status) + '</span></td></tr>';
          }).join('') || '<tr><td colspan="4" class="muted">Antrean kosong.</td></tr>') +
          '</tbody></table></div>' +
        '</div>' +
      '</div>');

    document.getElementById('nf-save').onclick = async function () {
      const res = await P.api('notif.configSave', {
        waAktif: document.getElementById('nf-wa').checked, emailAktif: document.getElementById('nf-em').checked,
        token: document.getElementById('nf-tok').value || undefined, namaPengirim: document.getElementById('nf-snd').value,
        jeda: document.getElementById('nf-jeda').value
      });
      P.toast(res.message, res.success ? 'ok' : 'bad');
      if (res.success) pageNotif();
    };
    document.getElementById('nf-proc').onclick = async function () {
      const res = await P.api('notif.processNow', {});
      P.toast(res.success ? 'Antrean diproses.' : res.message, res.success ? 'ok' : 'bad');
      pageNotif();
    };
    document.getElementById('nf-test-wa').onclick = async function () {
      const no = prompt('Masukkan nomor WA tujuan tes (08...):');
      if (!no) return;
      const res = await P.api('wa.test', { nomor: no });
      P.toast(res.message, res.success ? 'ok' : 'bad');
    };
    document.getElementById('nf-test-em').onclick = async function () {
      const em = prompt('Masukkan email tujuan tes:');
      if (!em) return;
      const res = await P.api('email.test', { email: em });
      P.toast(res.message, res.success ? 'ok' : 'bad');
    };
  }

  // =========================================================================
  // 12. PENGATURAN SISTEM & SUARA PERINGATAN
  // =========================================================================
  async function pageSettings() {
    setBody('Pengaturan & Suara Peringatan', loadingHtml('Memuat pengaturan sistem...'));
    const [rs, rsu, rsys] = await Promise.all([P.api('set.get', {}), P.api('suara.list', {}), P.api('sys.status', {})]);
    const sets = (rs && rs.data) || [], suaras = (rsu && rsu.data) || [], sys = (rsys && rsys.data) || {};

    setBody('Pengaturan & Suara Peringatan',
      '<div class="grid2" style="margin-bottom:16px">' +
        '<div class="card">' +
          '<div class="card-hd"><h4>Pengaturan Perusahaan &amp; Proctoring</h4></div>' +
          sets.map(function (s) {
            return '<div class="fg"><label class="label">' + P.esc(s.kunci) + ' <span class="muted">(' + P.esc(s.ket) + ')</span></label>' +
              '<input class="inp" data-set="' + P.esc(s.kunci) + '" value="' + P.esc(s.nilai) + '"></div>';
          }).join('') +
          '<button class="btn btn-gold" id="set-save">Simpan Pengaturan</button>' +
        '</div>' +
        '<div class="card">' +
          '<div class="card-hd"><h4>Status Sistem Backend GAS</h4></div>' +
          '<div style="font-size:13.5px;line-height:1.9">' +
            '<div>Versi Backend: <b>' + P.esc(sys.versi || '-') + '</b></div>' +
            '<div>Spreadsheet ID: <code>' + P.esc(sys.spreadsheetId || '-') + '</code></div>' +
            '<div>Trigger Otomatis (tick 1 mnt): <b>' + (sys.tickAktif ? 'Aktif' : 'Belum Aktif') + '</b></div>' +
            '<div>Keep-Warm Cache: <b>' + (sys.keepWarm ? 'Aktif' : 'Nonaktif') + '</b></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-hd"><h4>Konfigurasi Voice Warning (Audio Peringatan)</h4><button class="btn btn-gold btn-sm" id="suara-save">Simpan Suara</button></div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Gender</th><th>Level</th><th>Teks Peringatan (TTS)</th><th>URL Audio Drive (opsional)</th><th>Aktif</th></tr></thead><tbody>' +
        suaras.map(function (x) {
          return '<tr><td><code>' + P.esc(x.ID_Suara) + '</code></td><td>' + P.esc(x.Gender_Suara) + '</td><td>Level ' + x.Level_Eskalasi + '</td>' +
            '<td><input class="inp" data-steks="' + P.esc(x.ID_Suara) + '" value="' + P.esc(x.Teks_Peringatan) + '"></td>' +
            '<td><input class="inp" data-surl="' + P.esc(x.ID_Suara) + '" value="' + P.esc(x.URL_File_Audio) + '" placeholder="https://drive.google.com/..."></td>' +
            '<td><input type="checkbox" data-sakt="' + P.esc(x.ID_Suara) + '" ' + (String(x.Aktif).toLowerCase() === 'ya' ? 'checked' : '') + '></td></tr>';
        }).join('') +
        '</tbody></table></div>' +
      '</div>');

    document.getElementById('set-save').onclick = async function () {
      const nilai = {};
      document.querySelectorAll('[data-set]').forEach(function (el) { nilai[el.getAttribute('data-set')] = el.value; });
      const res = await P.api('set.save', { nilai: nilai });
      P.toast(res.success ? 'Pengaturan tersimpan.' : res.message, res.success ? 'ok' : 'bad');
    };
    document.getElementById('suara-save').onclick = async function () {
      const rows = suaras.map(function (x) {
        return {
          ID_Suara: x.ID_Suara,
          Teks_Peringatan: document.querySelector('[data-steks="' + x.ID_Suara + '"]').value,
          URL_File_Audio: document.querySelector('[data-surl="' + x.ID_Suara + '"]').value,
          Aktif: document.querySelector('[data-sakt="' + x.ID_Suara + '"]').checked ? 'Ya' : 'Tidak'
        };
      });
      const res = await P.api('suara.save', { rows: rows });
      P.toast(res.message, res.success ? 'ok' : 'bad');
    };
  }

  function openGantiSandi() {
    P.modal({
      title: 'Ganti Kata Sandi',
      html:
        '<div class="fg"><label class="label">Kata Sandi Lama</label><input class="inp" type="password" id="gp-lama"></div>' +
        '<div class="fg"><label class="label">Kata Sandi Baru (min. 8 karakter, huruf &amp; angka)</label><input class="inp" type="password" id="gp-baru"></div>',
      footer: '<button class="btn btn-ghost" onclick="PCBT.closeModal()">Batal</button><button class="btn btn-gold" id="gp-save">Simpan Sandi</button>'
    });
    document.getElementById('gp-save').onclick = async function () {
      const res = await P.api('auth.gantiSandi', { lama: document.getElementById('gp-lama').value, baru: document.getElementById('gp-baru').value });
      P.toast(res.message, res.success ? 'ok' : 'bad');
      if (res.success && res.data && res.data.token) {
        _sesi.token = res.data.token;
        P.setSession(_sesi);
        P.closeModal();
      }
    };
  }

  window.PCBT_ADMIN = {
    mount: async function (sesi) {
      _sesi = sesi;
      const hashRoute = (location.hash || '').replace(/^#\/?/, '').split('/')[0];
      if (hashRoute && MENU.some(function (m) { return m.id === hashRoute; })) _route = hashRoute;
      renderShell();
      const rb = await P.api('boot', {});
      if (rb && rb.success && rb.data) {
        _boot = rb.data;
        renderShell();
      }
      loadPage(false);
    }
  };
})();
