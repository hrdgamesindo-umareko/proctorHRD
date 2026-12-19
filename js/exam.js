/*
 * ProctorHRD — exam.js
 * Ruang Asesmen Peserta (Karyawan / Kandidat):
 *  - Halaman Instruksi + Pakta Integritas/NDA
 *  - Mode Pengerjaan PG (A-E), SJT/Likert (tanpa acak opsi), Essay/Studi Kasus
 *  - Proctoring client-side (Page Visibility, Window Blur, Fullscreen, anti-copy/DevTools)
 *  - Peringatan Audio (beep + Google Drive audio / TTS Indonesia bertingkat)
 *  - Autosave terenkripsi lokal + sync berkala & submit otomatis
 *  - Kartu Hasil & Sertifikat Kompetensi + QR Verifikasi
 */
(function () {
  'use strict';
  const P = window.PCBT;
  const appEl = document.getElementById('app');

  let _sesi = null;
  let _data = null;
  let _ans = {};        // { [soalId]: { v: string, r: boolean } }
  let _rev = 0;
  let _curIdx = 0;
  let _violQueue = [];
  let _violCount = 0;
  let _lastActionAt = Date.now();
  let _lastFocus = 1;
  let _lastViolAt = 0;
  let _syncTimer = null;
  let _tickTimer = null;
  let _inExam = false;
  let _submitting = false;
  let _handlers = [];

  function ansKey() { return 'phrd_ans_' + (_sesi && _sesi.ujian ? _sesi.ujian.id : '') + '_' + (_sesi && _sesi.me ? _sesi.me.id : ''); }

  function loadLocalAns() {
    try { return JSON.parse(localStorage.getItem(ansKey()) || '{}'); } catch (e) { return {}; }
  }
  function saveLocalAns() {
    try { localStorage.setItem(ansKey(), JSON.stringify({ rev: _rev, ans: _ans })); } catch (e) {}
  }

  function addListener(target, evt, fn, opts) {
    target.addEventListener(evt, fn, opts);
    _handlers.push(function () { target.removeEventListener(evt, fn, opts); });
  }

  function cleanupExam() {
    _inExam = false;
    clearInterval(_syncTimer);
    clearInterval(_tickTimer);
    _handlers.forEach(function (off) { try { off(); } catch (e) {} });
    _handlers = [];
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    }
  }

  function playBeep() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(740, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.46);
    } catch (e) {}
  }

  function playVoiceWarning(jenis, ke) {
    const cfg = (_data && _data.suara) || { aktif: false, items: [] };
    if (!cfg.aktif) return false;
    playBeep();
    const lv = Math.min(3, Math.max(1, ke));
    const item = cfg.items.find(function (x) { return (x.j === jenis || x.j === 'Semua') && x.lv === lv; })
      || cfg.items.find(function (x) { return x.lv === lv; })
      || cfg.items[0];
    if (item && item.url) {
      try {
        const audio = new Audio(item.url);
        audio.play().catch(function () { speakText(item.teks, cfg.gender); });
        return true;
      } catch (e) {}
    }
    const teks = (item && item.teks) || 'Pelanggaran terdeteksi. Anda dilarang meninggalkan layar asesmen.';
    speakText(teks, cfg.gender);
    return true;
  }

  function speakText(teks, gender) {
    try {
      if (!('speechSynthesis' in window) || !teks) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(teks);
      u.lang = 'id-ID';
      u.rate = 1.02;
      u.pitch = gender === 'Laki-laki' ? 0.88 : 1.08;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }

  function renderIntro() {
    cleanupExam();
    const u = _sesi.ujian, me = _sesi.me;
    const procLabel = u.modeProctoring === 'Santai' ? 'Santai (Evaluasi / Tanpa Lockdown)'
      : u.modeProctoring === 'Standar' ? 'Standar (Log & Audio Warning)'
      : 'Ketat (Fullscreen Lockdown + Auto-DQ maks ' + u.batas + 'x)';

    appEl.innerHTML =
      '<div style="min-height:100vh;padding:24px 16px;display:flex;align-items:center;justify-content:center">' +
        '<div class="card" style="max-width:720px;width:100%;padding:28px">' +
          '<div class="card-hd">' +
            '<div style="display:flex;align-items:center;gap:12px">' +
              '<div class="brand-mark"><span class="ms fill">assignment_ind</span></div>' +
              '<div><h2>' + P.esc(u.nama) + '</h2><p class="tiny muted">' + P.esc(u.jenisAsesmen) + ' · ' + P.esc(u.mapel) + '</p></div>' +
            '</div>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="btn-exit-intro"><span class="ms">logout</span>Keluar</button>' +
          '</div>' +
          '<div class="grid2" style="background:var(--s-low);padding:16px;border-radius:18px;margin-bottom:16px">' +
            '<div><span class="label">Peserta</span><b>' + P.esc(me.nama) + '</b><div class="tiny muted">' + P.esc(me.tipePeserta || 'Peserta') + ' · NIK/ID: ' + P.esc(me.nis) + '</div></div>' +
            '<div><span class="label">Departemen / Jabatan</span><b>' + P.esc(me.departemen || me.kelas || '-') + '</b><div class="tiny muted">' + P.esc(me.jabatan || '-') + '</div></div>' +
          '</div>' +
          '<div class="grid4" style="margin-bottom:18px">' +
            '<div class="card" style="padding:12px"><span class="label">Durasi</span><b>' + u.durasi + ' menit</b></div>' +
            '<div class="card" style="padding:12px"><span class="label">Jumlah Soal</span><b>' + u.jumlahSoal + ' butir</b></div>' +
            '<div class="card" style="padding:12px"><span class="label">Passing Grade</span><b>' + (u.passingGrade > 0 ? u.passingGrade : 'Pemetaan') + '</b></div>' +
            '<div class="card" style="padding:12px"><span class="label">Proctoring</span><b class="tiny">' + P.esc(u.modeProctoring) + '</b></div>' +
          '</div>' +
          '<div style="margin-bottom:16px">' +
            '<span class="label">Aturan &amp; Instruksi Asesmen</span>' +
            '<div style="background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px;font-size:13.5px;line-height:1.6">' +
              (u.instruksi ? '<p style="margin-bottom:8px;white-space:pre-wrap">' + P.esc(u.instruksi) + '</p>' : '') +
              '<ul style="margin:0;padding-left:18px">' +
                '<li>Mode pengawasan: <b>' + P.esc(procLabel) + '</b>.</li>' +
                '<li>Jawaban tersimpan otomatis setiap perubahan ke perangkat dan server.</li>' +
                (u.modeProctoring !== 'Santai' ? '<li>Dilarang berpindah tab, membuka aplikasi lain, keluar dari layar penuh, atau menyalin teks soal.</li>' : '') +
              '</ul>' +
            '</div>' +
          '</div>' +
          (u.wajibPakta ?
            '<label style="display:flex;gap:10px;align-items:flex-start;background:var(--warn-bg);padding:14px;border-radius:16px;margin-bottom:18px;cursor:pointer">' +
              '<input type="checkbox" id="chk-pakta" style="margin-top:3px;width:18px;height:18px">' +
              '<span style="font-size:13.5px;line-height:1.5"><b>Pakta Integritas:</b> ' + P.esc(_sesi.paktaIntegritas || 'Saya berjanji mengerjakan asesmen ini secara jujur dan mandiri.') + '</span>' +
            '</label>' : '') +
          '<div style="display:flex;justify-content:flex-end;gap:10px">' +
            '<button type="button" class="btn btn-gold" id="btn-mulai" style="padding:12px 24px"><span class="ms">play_arrow</span>' + (_sesi.mulai ? 'Lanjutkan Asesmen' : 'Mulai Asesmen Sekarang') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('btn-exit-intro').onclick = P.logout;
    document.getElementById('btn-mulai').onclick = async function () {
      const chk = document.getElementById('chk-pakta');
      if (chk && !chk.checked) return P.toast('Centang persetujuan Pakta Integritas terlebih dahulu.', 'warn');
      const btn = document.getElementById('btn-mulai');
      btn.disabled = true; btn.textContent = 'Menyiapkan soal...';
      if (u.modeProctoring !== 'Santai' && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(function () {});
      }
      const r = await P.api('exam.start', {});
      btn.disabled = false;
      if (!r.success) {
        btn.innerHTML = '<span class="ms">play_arrow</span>Mulai Asesmen Sekarang';
        return P.toast(r.message, 'bad');
      }
      if (r.data && (r.data.cmd === 'done' || r.data.cmd === 'dq')) return loadAndRenderResult();
      if (r.data && r.data.cmd === 'kicked') return P.onAuthExpired(r.message);
      startExamSession(r.data);
    };
  }

  function startExamSession(data) {
    _data = data;
    _violCount = data.viol || 0;
    const local = loadLocalAns();
    _ans = Object.assign({}, data.jawaban || {}, local.ans || {});
    _rev = Math.max(1, local.rev || 1);
    _curIdx = 0;
    _inExam = true;
    _submitting = false;

    renderExamWorkspace();
    attachProctoring();
    startTimers();
  }

  function countAnswered() {
    let ans = 0, ragu = 0;
    (_data.soal || []).forEach(function (q) {
      const a = _ans[q.id];
      if (a && String(a.v || '').trim() !== '') ans++;
      if (a && a.r) ragu++;
    });
    return { ans: ans, ragu: ragu, total: (_data.soal || []).length };
  }

  function renderExamWorkspace() {
    const u = _data.ujian;
    const st = countAnswered();
    const isSantai = u.modeProctoring === 'Santai';

    appEl.innerHTML =
      '<div class="exam-shell">' +
        '<header class="exam-top">' +
          '<div>' +
            '<div style="font-weight:800;font-size:16px">' + P.esc(u.nama) + '</div>' +
            '<div class="tiny" style="opacity:.8">' + P.esc(_data.siswa.nama) + ' (' + P.esc(_data.siswa.nis) + ') · ' + P.esc(u.jenisAsesmen) + '</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
            (!isSantai ? '<span class="badge" id="ex-viol" style="background:rgba(255,255,255,.14);color:#fff">Pelanggaran: ' + _violCount + (u.batas > 0 ? '/' + u.batas : '') + '</span>' : '') +
            '<span class="badge" id="ex-sync" style="background:rgba(255,255,255,.14);color:#b7f0cc">Tersimpan</span>' +
            '<div class="exam-timer" id="ex-timer"><span class="ms">timer</span><span id="ex-time-txt">--:--</span></div>' +
          '</div>' +
        '</header>' +
        '<div id="ex-bc" style="display:' + (_data.bc ? 'block' : 'none') + ';background:var(--gold-soft);color:var(--forest-deep);padding:10px 20px;font-size:13.5px;font-weight:600">' +
          (_data.bc ? '📢 Siaran Pengawas (' + P.esc(_data.bc.dari) + '): ' + P.esc(_data.bc.m) : '') +
        '</div>' +
        '<main class="exam-body">' +
          '<section id="ex-qcard" class="q-card"></section>' +
          '<aside class="card" style="height:fit-content;position:sticky;top:76px">' +
            '<div class="card-hd" style="margin-bottom:10px"><h4>Navigasi Soal</h4><span class="tiny muted" id="ex-prog">' + st.ans + '/' + st.total + '</span></div>' +
            '<div class="num-grid" id="ex-grid"></div>' +
            '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:14px 0;font-size:11.5px;color:var(--outline)">' +
              '<span>■ Hijau: Terjawab</span><span>■ Gold: Ragu</span><span>□ Putih: Kosong</span>' +
            '</div>' +
            '<button type="button" class="btn btn-gold" id="btn-finish-exam" style="width:100%"><span class="ms">task_alt</span>Selesai &amp; Kumpulkan</button>' +
          '</aside>' +
        '</main>' +
      '</div>';

    document.getElementById('btn-finish-exam').onclick = confirmSubmit;
    renderQuestion();
    renderNavGrid();
    updateTimerDisplay();
  }

  function renderQuestion() {
    const soal = _data.soal || [];
    const q = soal[_curIdx];
    const card = document.getElementById('ex-qcard');
    if (!q || !card) return;
    const cur = _ans[q.id] || { v: '', r: false };
    const tipeBadge = q.t === 'SJT' ? 'Situational / Skala' : q.t === 'Essay' ? 'Studi Kasus / Uraian' : 'Pilihan Ganda';

    let inputHtml = '';
    if (q.t === 'Essay') {
      inputHtml =
        '<div class="fg">' +
          '<label class="label">Jawaban Anda</label>' +
          '<textarea class="txt" id="ex-essay" rows="8" placeholder="Tuliskan analisis atau jawaban lengkap Anda di sini...">' + P.esc(cur.v || '') + '</textarea>' +
          '<div class="tiny muted" style="margin-top:6px;text-align:right" id="ex-char">' + String(cur.v || '').length + ' karakter</div>' +
        '</div>';
    } else {
      inputHtml = '<div class="opt-list">' + (q.o || []).map(function (op) {
        const sel = String(cur.v || '').toUpperCase() === op.k;
        return '<button type="button" class="opt-item ' + (sel ? 'sel' : '') + '" data-opt="' + P.esc(op.k) + '">' +
          '<span class="opt-key">' + P.esc(op.k) + '</span>' +
          '<span style="line-height:1.5">' + P.esc(op.t) + '</span>' +
        '</button>';
      }).join('') + '</div>';
    }

    card.innerHTML =
      '<div class="card-hd">' +
        '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
          '<span class="badge b-gold">Soal ' + (_curIdx + 1) + ' / ' + soal.length + '</span>' +
          '<span class="badge b-neu">' + P.esc(tipeBadge) + '</span>' +
          (q.dim ? '<span class="badge b-ok">' + P.esc(q.dim) + '</span>' : '') +
        '</div>' +
        '<button type="button" class="btn btn-sm ' + (cur.r ? 'btn-gold' : 'btn-ghost') + '" id="btn-ragu"><span class="ms">flag</span>' + (cur.r ? 'Ditandai Ragu' : 'Ragu-ragu') + '</button>' +
      '</div>' +
      '<div class="q-text">' + P.esc(q.q) + '</div>' +
      (q.g ? '<img class="q-img" src="' + P.esc(q.g) + '" alt="Lampiran soal">' : '') +
      inputHtml +
      '<div style="display:flex;justify-content:space-between;gap:10px;margin-top:22px;padding-top:16px;border-top:1px solid var(--line)">' +
        '<button type="button" class="btn btn-ghost" id="btn-prev" ' + (_curIdx === 0 ? 'disabled' : '') + '><span class="ms">chevron_left</span>Sebelumnya</button>' +
        (_curIdx < soal.length - 1
          ? '<button type="button" class="btn btn-forest" id="btn-next">Berikutnya<span class="ms">chevron_right</span></button>'
          : '<button type="button" class="btn btn-gold" id="btn-next-end"><span class="ms">task_alt</span>Review &amp; Submit</button>') +
      '</div>';

    if (q.t === 'Essay') {
      const ta = document.getElementById('ex-essay');
      ta.oninput = function () {
        _lastActionAt = Date.now();
        _ans[q.id] = { v: ta.value, r: !!(_ans[q.id] && _ans[q.id].r) };
        _rev++;
        saveLocalAns();
        document.getElementById('ex-char').textContent = ta.value.length + ' karakter';
        markDirty();
        renderNavGrid();
      };
    } else {
      card.querySelectorAll('[data-opt]').forEach(function (btn) {
        btn.onclick = function () {
          _lastActionAt = Date.now();
          const k = btn.getAttribute('data-opt');
          _ans[q.id] = { v: k, r: !!(_ans[q.id] && _ans[q.id].r) };
          _rev++;
          saveLocalAns();
          markDirty();
          renderQuestion();
          renderNavGrid();
        };
      });
    }

    document.getElementById('btn-ragu').onclick = function () {
      _lastActionAt = Date.now();
      const prev = _ans[q.id] || { v: '', r: false };
      _ans[q.id] = { v: prev.v, r: !prev.r };
      _rev++;
      saveLocalAns();
      markDirty();
      renderQuestion();
      renderNavGrid();
    };
    document.getElementById('btn-prev').onclick = function () { _curIdx = Math.max(0, _curIdx - 1); renderQuestion(); renderNavGrid(); };
    const nxt = document.getElementById('btn-next');
    if (nxt) nxt.onclick = function () { _curIdx = Math.min(soal.length - 1, _curIdx + 1); renderQuestion(); renderNavGrid(); };
    const endBtn = document.getElementById('btn-next-end');
    if (endBtn) endBtn.onclick = confirmSubmit;
  }

  function renderNavGrid() {
    const grid = document.getElementById('ex-grid');
    const prog = document.getElementById('ex-prog');
    if (!grid) return;
    const soal = _data.soal || [];
    const st = countAnswered();
    if (prog) prog.textContent = st.ans + '/' + st.total + ' terjawab';
    grid.innerHTML = soal.map(function (q, i) {
      const a = _ans[q.id];
      const cls = ['num-btn'];
      if (a && a.r) cls.push('ragu');
      else if (a && String(a.v || '').trim() !== '') cls.push('ans');
      if (i === _curIdx) cls.push('cur');
      return '<button type="button" class="' + cls.join(' ') + '" data-idx="' + i + '">' + (i + 1) + '</button>';
    }).join('');
    grid.querySelectorAll('[data-idx]').forEach(function (b) {
      b.onclick = function () { _curIdx = Number(b.getAttribute('data-idx')); renderQuestion(); renderNavGrid(); };
    });
  }

  function markDirty() {
    const el = document.getElementById('ex-sync');
    if (el) { el.textContent = 'Menyimpan...'; el.style.color = '#ffe8a3'; }
  }

  function recordViolation(jenis, ket) {
    if (!_inExam || _submitting || _data.ujian.modeProctoring === 'Santai') return;
    const now = Date.now();
    if (now - _lastViolAt < 1800) return; // debounce event beruntun
    _lastViolAt = now;
    _violCount++;
    const audioPlayed = playVoiceWarning(jenis, _violCount);
    _violQueue.push({ id: 'V-' + now + '-' + Math.random().toString(36).slice(2, 6), j: jenis, t: P.serverNow(), a: audioPlayed, k: ket || '' });

    const vb = document.getElementById('ex-viol');
    if (vb) vb.textContent = 'Pelanggaran: ' + _violCount + (_data.ujian.batas > 0 ? '/' + _data.ujian.batas : '');

    if (_data.ujian.modeProctoring === 'Ketat' && _data.ujian.batas > 0 && _violCount >= _data.ujian.batas) {
      submitExam('pelanggaran');
      return;
    }

    P.modal({
      title: '⚠️ Peringatan Integritas Asesmen',
      staticBackdrop: true,
      html: '<p style="line-height:1.6">Sistem mendeteksi pelanggaran: <b>' + P.esc(jenis) + '</b> (Pelanggaran ke-<b>' + _violCount + '</b>' +
        (_data.ujian.modeProctoring === 'Ketat' && _data.ujian.batas > 0 ? ' dari batas maksimal <b>' + _data.ujian.batas + '</b>' : '') + ').</p>' +
        '<p class="tiny muted" style="margin-top:8px">Tetap berada di halaman layar penuh asesmen hingga selesai.</p>',
      footer: '<button type="button" class="btn btn-gold" id="btn-resume-fs">Kembali ke Asesmen</button>'
    });
    document.getElementById('btn-resume-fs').onclick = function () {
      P.closeModal();
      if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
    };
    doSync(true);
  }

  function attachProctoring() {
    if (_data.ujian.modeProctoring === 'Santai') return;
    addListener(document, 'visibilitychange', function () {
      _lastFocus = document.hidden ? 0 : 1;
      if (document.hidden) recordViolation('Pindah Tab', 'Tab disembunyikan');
    });
    addListener(window, 'blur', function () {
      _lastFocus = 0;
      recordViolation('Blur Focus', 'Jendela kehilangan fokus');
    });
    addListener(window, 'focus', function () { _lastFocus = 1; });
    addListener(document, 'fullscreenchange', function () {
      if (!document.fullscreenElement && _inExam && !_submitting) recordViolation('Keluar Fullscreen', 'Keluar dari mode fullscreen');
    });
    addListener(document, 'contextmenu', function (e) { e.preventDefault(); });
    addListener(document, 'keydown', function (e) {
      const k = (e.key || '').toUpperCase();
      if (k === 'F12' || (e.ctrlKey && e.shiftKey && ['I', 'J', 'C'].indexOf(k) > -1) || (e.ctrlKey && ['U', 'C', 'V', 'X'].indexOf(k) > -1)) {
        if (e.target && e.target.id === 'ex-essay' && ['C', 'V', 'X'].indexOf(k) === -1) return;
        e.preventDefault();
        P.toast('Pintasan keyboard dinonaktifkan selama asesmen.', 'warn');
      }
    });
  }

  function updateTimerDisplay() {
    if (!_data) return;
    const sisa = Math.max(0, Math.floor((_data.deadline - P.serverNow()) / 1000));
    const el = document.getElementById('ex-time-txt');
    const wrap = document.getElementById('ex-timer');
    if (el) el.textContent = P.fmtDurasi(sisa);
    if (wrap) wrap.classList.toggle('warn', sisa <= 300);
    if (sisa <= 0 && _inExam && !_submitting) submitExam('waktu');
  }

  async function doSync(force) {
    if (!_inExam || _submitting) return;
    const st = countAnswered();
    const idleSec = Math.floor((Date.now() - _lastActionAt) / 1000);
    const body = {
      rev: _rev,
      a: _ans,
      z: false,
      v: _violQueue.slice(0, 10),
      hb: { c: _curIdx + 1, n: st.ans, N: st.total, r: st.ragu, f: _lastFocus, i: idleSec, net: navigator.onLine ? 'online' : 'offline' }
    };
    const sentViolIds = body.v.map(function (x) { return x.id; });
    const r = await P.api('exam.sync', body);
    const syncEl = document.getElementById('ex-sync');
    if (!r.success) {
      if (syncEl) { syncEl.textContent = 'Offline (lokal aman)'; syncEl.style.color = '#ffc641'; }
      return;
    }
    if (sentViolIds.length) {
      _violQueue = _violQueue.filter(function (v) { return sentViolIds.indexOf(v.id) === -1; });
    }
    const d = r.data || {};
    if (d.cmd === 'kicked') { cleanupExam(); return P.onAuthExpired(r.message); }
    if (d.cmd === 'dq' || d.cmd === 'done') { cleanupExam(); return loadAndRenderResult(); }
    if (d.cmd === 'timeup') { return submitExam('waktu'); }
    if (d.deadline) _data.deadline = d.deadline;
    if (typeof d.viol === 'number') {
      _violCount = Math.max(_violCount, d.viol);
      const vb = document.getElementById('ex-viol');
      if (vb) vb.textContent = 'Pelanggaran: ' + _violCount + (_data.ujian.batas > 0 ? '/' + _data.ujian.batas : '');
    }
    const bcEl = document.getElementById('ex-bc');
    if (bcEl) {
      if (d.bc && d.bc.m) {
        bcEl.style.display = 'block';
        bcEl.textContent = '📢 Siaran Pengawas (' + d.bc.dari + '): ' + d.bc.m;
      } else bcEl.style.display = 'none';
    }
    if (d.msgs && d.msgs.length) {
      d.msgs.forEach(function (m) { P.toast('Pesan Pengawas: ' + m.m, 'warn'); });
    }
    if (syncEl) { syncEl.textContent = 'Tersimpan'; syncEl.style.color = '#b7f0cc'; }
    if (force) updateTimerDisplay();
  }

  function startTimers() {
    const sec = Math.max(10, Number(_data.syncDetik || 20));
    _syncTimer = setInterval(function () { doSync(false); }, sec * 1000);
    _tickTimer = setInterval(updateTimerDisplay, 1000);
  }

  function confirmSubmit() {
    const st = countAnswered();
    const kosong = st.total - st.ans;
    P.modal({
      title: 'Kumpulkan Asesmen?',
      html: '<p style="line-height:1.6">Anda telah menjawab <b>' + st.ans + '</b> dari <b>' + st.total + '</b> soal' +
        (kosong > 0 ? ' (<span style="color:var(--bad)"><b>' + kosong + '</b> belum dijawab</span>)' : '') +
        (st.ragu > 0 ? ' dan menandai <b>' + st.ragu + '</b> soal ragu-ragu' : '') + '.</p>' +
        '<p class="tiny muted" style="margin-top:8px">Setelah dikirim, jawaban tidak dapat diubah kembali.</p>',
      footer: '<button type="button" class="btn btn-ghost" onclick="PCBT.closeModal()">Periksa Lagi</button>' +
              '<button type="button" class="btn btn-gold" id="btn-do-submit"><span class="ms">send</span>Ya, Kumpulkan Sekarang</button>'
    });
    document.getElementById('btn-do-submit').onclick = function () {
      P.closeModal();
      submitExam('manual');
    };
  }

  async function submitExam(alasan) {
    if (_submitting) return;
    _submitting = true;
    cleanupExam();
    appEl.innerHTML = '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px">' +
      '<span style="width:32px;height:32px;border:3px solid rgba(27,67,50,.2);border-top-color:#1B4332;border-radius:50%;animation:s .7s linear infinite"></span>' +
      '<b>Mengirim jawaban &amp; menghitung skor kompetensi...</b></div>';
    const r = await P.api('exam.submit', { a: _ans, z: false, alasan: alasan || 'manual' });
    if (!r.success) {
      P.toast(r.message, 'bad');
      return loadAndRenderResult();
    }
    try { localStorage.removeItem(ansKey()); } catch (e) {}
    renderResult(r.data);
  }

  async function loadAndRenderResult() {
    const r = await P.api('exam.result', {});
    if (!r.success) {
      appEl.innerHTML = '<div style="padding:40px;text-align:center"><p>' + P.esc(r.message) + '</p><button class="btn btn-forest" onclick="PCBT.logout()">Keluar</button></div>';
      return;
    }
    renderResult(r.data);
  }

  function renderResult(d) {
    cleanupExam();
    const s = d.siswa || {}, u = d.ujian || {}, komp = d.skorKompetensi || {}, kKeys = Object.keys(komp);
    const verUrl = location.origin + location.pathname.replace(/\/[^\/]*$/, '') + '/verify.html?id=' +
      encodeURIComponent((d.verifikasi && d.verifikasi.id) || '') + '&s=' + encodeURIComponent((d.verifikasi && d.verifikasi.s) || '');

    appEl.innerHTML =
      '<div style="min-height:100vh;padding:26px 16px;display:flex;justify-content:center">' +
        '<div style="max-width:780px;width:100%">' +
          '<div class="card" style="padding:28px;margin-bottom:16px">' +
            '<div class="card-hd">' +
              '<div><h2>Hasil Asesmen — ' + P.esc(u.nama) + '</h2><p class="tiny muted">' + P.esc(d.institusi || '') + ' · ' + P.esc(u.jenisAsesmen || '') + '</p></div>' +
              '<div class="no-print" style="display:flex;gap:8px">' +
                '<button type="button" class="btn btn-ghost btn-sm" onclick="window.print()"><span class="ms">print</span>Cetak Kartu</button>' +
                '<button type="button" class="btn btn-forest btn-sm" id="btn-res-out"><span class="ms">logout</span>Selesai &amp; Keluar</button>' +
              '</div>' +
            '</div>' +
            '<div class="grid2" style="background:var(--s-low);padding:16px;border-radius:18px;margin-bottom:18px">' +
              '<div><span class="label">Nama Peserta</span><b>' + P.esc(s.nama) + '</b><div class="tiny muted">' + P.esc(s.tipePeserta) + ' · NIK/ID: ' + P.esc(s.nis) + '</div></div>' +
              '<div><span class="label">Departemen &amp; Jabatan</span><b>' + P.esc(s.departemen || s.kelas || '-') + '</b><div class="tiny muted">' + P.esc(s.jabatan || '-') + '</div></div>' +
            '</div>' +
            '<div class="grid3" style="margin-bottom:18px;align-items:center">' +
              '<div style="text-align:center;background:var(--forest-deep);color:#fff;padding:18px;border-radius:20px">' +
                '<span class="tiny" style="opacity:.8">Skor Akhir</span>' +
                '<div style="font:800 40px/1.1 var(--f-head);color:var(--gold);margin:6px 0">' + (d.nilai !== null && d.nilai !== '' ? P.esc(P.fmtNum(d.nilai)) : '—') + '</div>' +
                (d.statusKelulusan ? '<div>' + P.badgeStatusKelulusan(d.statusKelulusan) + '</div>' : '<span class="badge b-warn">' + P.esc(d.status) + '</span>') +
              '</div>' +
              '<div style="font-size:13.5px;line-height:1.8">' +
                '<div>Status Sesi: <b>' + P.esc(d.status) + '</b></div>' +
                '<div>Terjawab: <b>' + d.terjawab + ' / ' + d.total + '</b></div>' +
                '<div>Pelanggaran: <b>' + d.viol + '</b></div>' +
                (d.rekomendasiHR ? '<div>Rekomendasi: <b>' + P.esc(d.rekomendasiHR) + '</b></div>' : '') +
                (d.berlakuSampai ? '<div>Berlaku s/d: <b>' + P.fmtTgl(d.berlakuSampai, false) + '</b></div>' : '') +
              '</div>' +
              '<div style="text-align:center">' +
                '<div id="qr-box" style="display:inline-block;padding:8px;background:#fff;border:1px solid var(--line);border-radius:14px"></div>' +
                '<div class="tiny muted" style="margin-top:6px"><a href="' + P.esc(verUrl) + '" target="_blank" rel="noopener">Verifikasi QR Online</a></div>' +
              '</div>' +
            '</div>' +
            (kKeys.length ?
              '<div style="margin-top:14px"><h4 style="margin-bottom:10px">Profil Skor per Dimensi Kompetensi</h4>' +
              kKeys.map(function (k) {
                const it = komp[k];
                return '<div class="prog-row"><span style="width:180px;font-size:13px;font-weight:600">' + P.esc(k) + '</span>' +
                  '<div class="prog-track"><div class="prog-fill" style="width:' + Math.min(100, it.persen) + '%"></div></div>' +
                  '<b style="width:58px;text-align:right;font-size:13px">' + P.fmtNum(it.persen) + '%</b></div>';
              }).join('') + '</div>' : '') +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('btn-res-out').onclick = P.logout;
    P.loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js').then(function () {
      const box = document.getElementById('qr-box');
      if (box && window.QRCode) new window.QRCode(box, { text: verUrl, width: 108, height: 108 });
    }).catch(function () {});
  }

  window.PCBT_EXAM = {
    mount: function (sesi) {
      _sesi = sesi;
      if (sesi.selesai) return loadAndRenderResult();
      renderIntro();
    }
  };
})();
