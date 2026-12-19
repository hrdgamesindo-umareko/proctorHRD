/*
 * ProctorHRD — app.js
 * Router utama: halaman login (Peserta & Staf HR), pemanasan backend GAS,
 * dan pemuatan modul exam.js / admin.js sesuai peran pengguna.
 */
(function () {
  'use strict';
  const P = window.PCBT;
  const CFG = window.PCBT_CONFIG || {};
  const appEl = document.getElementById('app');

  let _pubInfo = { NAMA_INSTITUSI: 'ProctorHRD', TAHUN_AJARAN: '2026', PENGUMUMAN_LOGIN: '' };

  function warmBackend() {
    if (!CFG.API_URL || CFG.API_URL.indexOf('https://') !== 0) return;
    fetch(CFG.API_URL + '?w=pub', { method: 'GET', mode: 'no-cors' }).catch(function () {});
  }

  function renderLogin(msg) {
    const q = new URLSearchParams(location.search);
    const preToken = q.get('token') || '';
    const preNik = q.get('nik') || q.get('nis') || '';
    const initialTab = q.get('tab') === 'staf' ? 'staf' : 'peserta';

    appEl.innerHTML =
      '<div class="login-page">' +
        '<section class="login-hero">' +
          '<div style="display:flex;align-items:center;gap:12px">' +
            '<div class="brand-mark"><span class="ms fill">verified_user</span></div>' +
            '<div><div class="brand-name">' + P.esc(P.APP_NAME) + '</div><div class="brand-sub">' + P.esc(_pubInfo.NAMA_INSTITUSI || 'Sistem Asesmen HRD') + '</div></div>' +
          '</div>' +
          '<div>' +
            '<h1>Seleksi Kandidat &amp; Uji Kompetensi Karyawan Berintegritas</h1>' +
            '<p style="opacity:.88;max-width:480px;line-height:1.65">Platform asesmen online terpadu untuk rekrutmen, pemetaan kompetensi multi-dimensi, psikotes/SJT, serta evaluasi pelatihan Pre-Test &amp; Post-Test.</p>' +
            '<div class="hero-pills">' +
              '<span class="hero-pill"><span class="ms">shield</span>Anti-Nyontek &amp; Audio Warning</span>' +
              '<span class="hero-pill"><span class="ms">psychology</span>PG, SJT &amp; Studi Kasus</span>' +
              '<span class="hero-pill"><span class="ms">analytics</span>Profil Kompetensi &amp; QR</span>' +
            '</div>' +
          '</div>' +
          '<div class="tiny" style="opacity:.7">Periode Aktif: ' + P.esc(_pubInfo.TAHUN_AJARAN || '2026') + ' · v' + P.esc(P.VERSION) + '</div>' +
        '</section>' +
        '<section class="login-panel">' +
          '<div class="login-box">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px">' +
              '<div><h2>Masuk ke Sistem</h2><p class="tiny muted">' + P.esc(_pubInfo.NAMA_INSTITUSI || 'Portal Asesmen HRD') + '</p></div>' +
              '<a href="./verify.html" class="btn btn-ghost btn-sm"><span class="ms">qr_code_2</span>Verifikasi</a>' +
            '</div>' +
            (_pubInfo.PENGUMUMAN_LOGIN ? '<div class="notice-banner"><span class="ms">campaign</span><span>' + P.esc(_pubInfo.PENGUMUMAN_LOGIN) + '</span></div>' : '') +
            (msg ? '<div class="notice-banner" style="background:var(--bad-bg);color:var(--bad)"><span class="ms">error</span><span>' + P.esc(msg) + '</span></div>' : '') +
            '<div class="tabs">' +
              '<button type="button" class="tab-btn ' + (initialTab === 'peserta' ? 'active' : '') + '" data-tab="peserta">Peserta Tes</button>' +
              '<button type="button" class="tab-btn ' + (initialTab === 'staf' ? 'active' : '') + '" data-tab="staf">HR Admin / Assessor</button>' +
            '</div>' +
            '<form id="form-peserta" style="display:' + (initialTab === 'peserta' ? 'block' : 'none') + '">' +
              '<div class="fg"><label class="label" for="inp-token">Token Asesmen</label>' +
                '<input class="inp" id="inp-token" placeholder="Contoh: HRD2026" value="' + P.esc(preToken) + '" autocomplete="off" style="text-transform:uppercase;font-weight:700;letter-spacing:.06em" required></div>' +
              '<div class="fg"><label class="label" for="inp-nik">NIK Karyawan / ID Kandidat</label>' +
                '<input class="inp" id="inp-nik" placeholder="Contoh: EMP202601 atau KND202601" value="' + P.esc(preNik) + '" autocomplete="off" required></div>' +
              '<button type="submit" class="btn btn-gold" style="width:100%;padding:12px" id="btn-login-peserta"><span class="ms">login</span>Masuk Ruang Asesmen</button>' +
              '<p class="tiny muted" style="margin-top:12px;text-align:center">Gunakan 1 perangkat selama tes berlangsung. Jika terkendala, hubungi tim HRD/Pengawas.</p>' +
            '</form>' +
            '<form id="form-staf" style="display:' + (initialTab === 'staf' ? 'block' : 'none') + '">' +
              '<div class="fg"><label class="label" for="inp-email">Email Staf HR / Assessor</label>' +
                '<input class="inp" id="inp-email" type="email" placeholder="hr.admin@perusahaan.com" required></div>' +
              '<div class="fg"><label class="label" for="inp-pass">Kata Sandi</label>' +
                '<input class="inp" id="inp-pass" type="password" placeholder="Masukkan kata sandi" required></div>' +
              '<button type="submit" class="btn btn-forest" style="width:100%;padding:12px" id="btn-login-staf"><span class="ms">admin_panel_settings</span>Masuk Panel HRD</button>' +
            '</form>' +
          '</div>' +
        '</section>' +
      '</div>';

    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.onclick = function () {
        document.querySelectorAll('.tab-btn').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        const t = b.getAttribute('data-tab');
        document.getElementById('form-peserta').style.display = t === 'peserta' ? 'block' : 'none';
        document.getElementById('form-staf').style.display = t === 'staf' ? 'block' : 'none';
      };
    });

    document.getElementById('form-peserta').onsubmit = async function (e) {
      e.preventDefault();
      const btn = document.getElementById('btn-login-peserta');
      const token = document.getElementById('inp-token').value.trim().toUpperCase();
      const nis = document.getElementById('inp-nik').value.trim();
      btn.disabled = true; btn.textContent = 'Memverifikasi...';
      const r = await P.api('auth.siswa', { token: token, nis: nis, device: P.getDeviceId() }, { noAuth: true });
      btn.disabled = false; btn.innerHTML = '<span class="ms">login</span>Masuk Ruang Asesmen';
      if (!r.success) return P.toast(r.message, 'bad');
      P.setSession(r.data);
      routeAfterAuth();
    };

    document.getElementById('form-staf').onsubmit = async function (e) {
      e.preventDefault();
      const btn = document.getElementById('btn-login-staf');
      const email = document.getElementById('inp-email').value.trim();
      const password = document.getElementById('inp-pass').value;
      const appUrl = location.origin + location.pathname.replace(/\/[^\/]*$/, '');
      btn.disabled = true; btn.textContent = 'Memeriksa akun...';
      const r = await P.api('auth.login', { email: email, password: password, appUrl: appUrl }, { noAuth: true });
      btn.disabled = false; btn.innerHTML = '<span class="ms">admin_panel_settings</span>Masuk Panel HRD';
      if (!r.success) return P.toast(r.message, 'bad');
      P.setSession(r.data);
      routeAfterAuth();
    };
  }

  async function routeAfterAuth() {
    const sesi = P.getSession();
    if (!sesi) return renderLogin();
    appEl.innerHTML = '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#012d1d;color:#fff;flex-direction:column;gap:12px">' +
      '<span style="width:32px;height:32px;border:3px solid rgba(255,198,65,.25);border-top-color:#ffc641;border-radius:50%;animation:s .7s linear infinite"></span>' +
      '<span class="tiny" style="opacity:.8">Memuat ruang kerja ProctorHRD...</span></div>';
    try {
      if (P.isPeserta(sesi.me.role)) {
        await P.loadScript('./js/exam.js?v=' + encodeURIComponent(P.VERSION));
        window.PCBT_EXAM.mount(sesi);
      } else {
        await P.loadScript('./js/admin.js?v=' + encodeURIComponent(P.VERSION));
        window.PCBT_ADMIN.mount(sesi);
      }
    } catch (e) {
      P.toast(e.message, 'bad');
      renderLogin(e.message);
    }
  }

  P.onAuthExpired = function (msg) { renderLogin(msg || 'Sesi berakhir. Silakan masuk kembali.'); };
  P.logout = async function () {
    await P.api('auth.logout', {}, { keepSession: true });
    P.setSession(null);
    location.hash = '';
    renderLogin();
  };

  (async function init() {
    warmBackend();
    const r = await P.api('pub.info', {}, { noAuth: true });
    if (r && r.success && r.data) {
      _pubInfo = r.data;
      document.title = P.APP_NAME + ' — ' + (_pubInfo.NAMA_INSTITUSI || 'Asesmen HRD');
    }
    if (P.getSession()) routeAfterAuth();
    else renderLogin();
  })();
})();
