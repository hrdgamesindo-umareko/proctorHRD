/*
 * ProctorHRD — core.js
 * Utilitas inti: panggilan API GAS bebas-preflight, manajemen sesi, format tanggal/angka,
 * modal/toast, parser CSV/Excel sederhana, dan loader skrip dinamis.
 */
(function () {
  'use strict';
  const CFG = window.PCBT_CONFIG || {};
  const STORE_SESI = 'phrd_sesi_v2';
  const STORE_DEV = 'phrd_device_id';
  let _serverOffset = 0;

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtNum(n) {
    if (n === null || n === undefined || n === '') return '—';
    const x = Number(n);
    if (!isFinite(x)) return String(n);
    return Number.isInteger(x) ? String(x) : x.toFixed(2).replace(/\.?0+$/, '');
  }

  function fmtTgl(ms, withTime) {
    if (!ms) return '-';
    const d = new Date(Number(ms));
    if (isNaN(d.getTime())) return '-';
    const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const tgl = String(d.getDate()).padStart(2, '0') + ' ' + bln[d.getMonth()] + ' ' + d.getFullYear();
    if (withTime === false) return tgl;
    return tgl + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function fmtDurasi(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const p = function (x) { return String(x).padStart(2, '0'); };
    return h > 0 ? p(h) + ':' + p(m) + ':' + p(s) : p(m) + ':' + p(s);
  }

  function toDatetimeLocal(ms) {
    if (!ms) return '';
    const d = new Date(Number(ms));
    const p = function (x) { return String(x).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function serverNow() { return Date.now() + _serverOffset; }

  function getDeviceId() {
    let id = localStorage.getItem(STORE_DEV);
    if (!id) {
      id = 'DEV-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 10).toUpperCase();
      localStorage.setItem(STORE_DEV, id);
    }
    return id;
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(STORE_SESI);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || !s.token) return null;
      return s;
    } catch (e) { return null; }
  }

  function setSession(sesi) {
    if (!sesi) localStorage.removeItem(STORE_SESI);
    else localStorage.setItem(STORE_SESI, JSON.stringify(sesi));
  }

  function isPeserta(role) { return role === 'Siswa' || role === 'Peserta'; }
  function isAdmin(role) { return role === 'Admin' || role === 'HR Admin'; }

  async function api(action, data, opts) {
    opts = opts || {};
    const url = CFG.API_URL;
    if (!url || url.indexOf('https://') !== 0) {
      return { success: false, message: 'URL Web App GAS belum diatur di js/config.js.' };
    }
    const sesi = opts.noAuth ? null : getSession();
    const payload = { action: action, token: sesi ? sesi.token : '', data: data || {} };
    try {
      // Gunakan text/plain agar menjadi CORS simple request (tanpa preflight OPTIONS di GAS)
      const res = await fetch(url, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      const text = await res.text();
      let json;
      try { json = JSON.parse(text); }
      catch (err) { return { success: false, message: 'Respons server tidak valid (pastikan Web App deploy "Anyone").' }; }
      if (json && json.st) _serverOffset = Number(json.st) - Date.now();
      if (json && json.nq > 0 && action !== 'notif.drain') {
        setTimeout(function () { fetch(url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'notif.drain', data: {} }) }).catch(function () {}); }, 800);
      }
      if (json && json.code === 'AUTH' && !opts.noAuth && !opts.keepSession) {
        setSession(null);
        if (window.PCBT && window.PCBT.onAuthExpired) window.PCBT.onAuthExpired(json.message);
      }
      return json;
    } catch (e) {
      return { success: false, offline: true, message: 'Gagal terhubung ke server: ' + (e.message || 'koneksi terputus') };
    }
  }

  function toast(msg, type) {
    let wrap = document.getElementById('toast-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'toast-wrap';
      wrap.className = 'toast-wrap';
      document.body.appendChild(wrap);
    }
    const el = document.createElement('div');
    el.className = 'toast toast-' + (type || 'info');
    el.innerHTML = '<span class="ms">' + (type === 'ok' ? 'check_circle' : type === 'bad' ? 'error' : type === 'warn' ? 'warning' : 'info') + '</span><span>' + esc(msg) + '</span>';
    wrap.appendChild(el);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 250); }, 3600);
  }

  function modal(opts) {
    closeModal();
    const ov = document.createElement('div');
    ov.id = 'pcbt-modal';
    ov.className = 'modal-ov';
    ov.innerHTML =
      '<div class="modal-box ' + (opts.wide ? 'modal-wide' : '') + '" role="dialog" aria-modal="true">' +
      '<div class="modal-hd"><h3>' + esc(opts.title || '') + '</h3>' +
      (opts.noClose ? '' : '<button type="button" class="icon-btn" id="mdl-x" aria-label="Tutup"><span class="ms">close</span></button>') +
      '</div><div class="modal-bd">' + (opts.html || '') + '</div>' +
      (opts.footer ? '<div class="modal-ft">' + opts.footer + '</div>' : '') +
      '</div>';
    document.body.appendChild(ov);
    if (!opts.noClose) {
      const x = document.getElementById('mdl-x');
      if (x) x.onclick = closeModal;
      ov.addEventListener('click', function (e) { if (e.target === ov && !opts.staticBackdrop) closeModal(); });
    }
    return ov;
  }

  function closeModal() {
    const ov = document.getElementById('pcbt-modal');
    if (ov) ov.remove();
  }

  const _loadedScripts = {};
  function loadScript(src) {
    if (_loadedScripts[src]) return _loadedScripts[src];
    _loadedScripts[src] = new Promise(function (resolve, reject) {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Gagal memuat skrip: ' + src)); };
      document.head.appendChild(s);
    });
    return _loadedScripts[src];
  }

  function parseCsv(text) {
    const rows = [];
    let row = [], val = '', inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i], nx = text[i + 1];
      if (inQ) {
        if (ch === '"' && nx === '"') { val += '"'; i++; }
        else if (ch === '"') inQ = false;
        else val += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === ',' || ch === ';' && rows.length === 0 && text.indexOf(',') === -1) { row.push(val); val = ''; }
        else if (ch === '\r') { /* skip */ }
        else if (ch === '\n') { row.push(val); rows.push(row); row = []; val = ''; }
        else val += ch;
      }
    }
    if (val.length || row.length) { row.push(val); rows.push(row); }
    if (rows.length < 2) return [];
    const hdr = rows[0].map(function (h) { return String(h || '').trim(); });
    return rows.slice(1).filter(function (r) { return r.some(function (c) { return String(c || '').trim() !== ''; }); }).map(function (r, idx) {
      const o = { _baris: idx + 2 };
      hdr.forEach(function (h, i) { if (h) o[h] = r[i] !== undefined ? String(r[i]).trim() : ''; });
      return o;
    });
  }

  function downloadCsv(filename, headers, rows) {
    const q = function (v) {
      const s = String(v === null || v === undefined ? '' : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [headers.map(q).join(',')].concat(rows.map(function (r) { return r.map(q).join(','); }));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  async function parseSpreadsheetFile(file) {
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.csv') || name.endsWith('.txt')) {
      return parseCsv(await file.text());
    }
    try {
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: 'array' });
      const sh = wb.Sheets[wb.SheetNames[0]];
      const raw = window.XLSX.utils.sheet_to_json(sh, { defval: '' });
      return raw.map(function (r, i) { return Object.assign({ _baris: i + 2 }, r); });
    } catch (e) {
      throw new Error('Gagal membaca file Excel. Gunakan format CSV atau pastikan koneksi internet aktif.');
    }
  }

  async function downloadXlsxOrCsv(filenameBase, headers, rows) {
    try {
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
      const aoa = [headers].concat(rows);
      const ws = window.XLSX.utils.aoa_to_sheet(aoa);
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, 'Data');
      window.XLSX.writeFile(wb, filenameBase + '.xlsx');
    } catch (e) {
      downloadCsv(filenameBase + '.csv', headers, rows);
    }
  }

  function badgeStatusKelulusan(st) {
    const s = String(st || '');
    if (s === 'Lolos' || s === 'Kompeten' || s === 'Direkomendasikan' || s === 'Siap Promosi') return '<span class="badge b-ok">' + esc(s) + '</span>';
    if (s === 'Tidak Lolos' || s === 'Belum Kompeten' || s === 'Diskualifikasi' || s === 'Tidak Direkomendasikan') return '<span class="badge b-bad">' + esc(s) + '</span>';
    if (s === 'Menunggu Review' || s === 'Dipertimbangkan' || s === 'Perlu Pelatihan') return '<span class="badge b-warn">' + esc(s) + '</span>';
    return '<span class="badge b-neu">' + esc(s || '-') + '</span>';
  }

  window.PCBT = {
    VERSION: CFG.VERSION || '2.0.0',
    APP_NAME: CFG.APP_NAME || 'ProctorHRD',
    esc: esc,
    fmtNum: fmtNum,
    fmtTgl: fmtTgl,
    fmtDurasi: fmtDurasi,
    toDatetimeLocal: toDatetimeLocal,
    serverNow: serverNow,
    getDeviceId: getDeviceId,
    getSession: getSession,
    setSession: setSession,
    isPeserta: isPeserta,
    isAdmin: isAdmin,
    api: api,
    toast: toast,
    modal: modal,
    closeModal: closeModal,
    loadScript: loadScript,
    parseSpreadsheetFile: parseSpreadsheetFile,
    downloadCsv: downloadCsv,
    downloadXlsxOrCsv: downloadXlsxOrCsv,
    badgeStatusKelulusan: badgeStatusKelulusan
  };

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }
})();
