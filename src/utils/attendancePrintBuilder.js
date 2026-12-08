// src/utils/attendancePrintBuilder.js
// Membangun dokumen HTML A4 resmi (Kop Surat, Rekap Per Anak Didik, Log Harian, TTD)
// dan mencetak via hidden iframe srcdoc terisolasi tanpa mencapture UI dashboard web.

const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeSignatureSrc(src) {
  if (typeof src !== 'string') return '';
  return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(src.trim()) ? src.trim() : '';
}

function formatDatePrintId(dateStr) {
  if (!dateStr) return '-';
  const raw = String(dateStr).slice(0, 10);
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0));
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    return `${days[dt.getUTCDay()]}, ${match[3]} ${MONTH_NAMES_ID[Number(match[2]) - 1]} ${match[1]}`;
  }
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
}

function statusPillClass(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'hadir') return 'st-hadir';
  if (s === 'terlambat') return 'st-terlambat';
  if (s === 'izin') return 'st-izin';
  if (s === 'sakit') return 'st-sakit';
  if (s === 'alfa' || s === 'alpa') return 'st-alfa';
  return 'st-other';
}

function statusDisplayLabel(status) {
  if (!status) return '-';
  const s = String(status).toLowerCase();
  if (s === 'alfa' || s === 'alpa') return 'Alfa';
  return status;
}

export function buildAttendancePrintHtml({
  institution = {},
  coordinator = {},
  month,
  year,
  records = [],
  mentees = [],
  stats = {},
  filterDescription = 'Semua Anak Didik & Semua Status'
}) {
  const periodLabel = `${MONTH_NAMES_ID[(Number(month) || 1) - 1] || month} ${year}`;
  const printedAtWib = new Date().toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }) + ' WIB';

  const branchName = institution.branch_name || 'BPJS Ketenagakerjaan Kantor Cabang Jakarta Gambir';
  const branchAddress = institution.branch_address || 'Jl. Kebon Sirih No. 40, Jakarta Pusat 10110';
  const branchPhone = institution.branch_phone || '(021) 3456789';
  const branchHeadName = institution.branch_head_name || 'Kepala Kantor Cabang';
  const branchHeadNpp = institution.branch_head_npp || '-';
  const coordName = coordinator?.full_name || institution.mentor_name || 'Koordinator Pembimbing';
  const coordNpp = coordinator?.unique_id || institution.mentor_npp || '-';

  const branchSigSrc = safeSignatureSrc(institution.branch_head_signature);
  const mentorSigSrc = safeSignatureSrc(institution.mentor_signature);

  // Build per-mentee recapitulation map from filtered records + mentees list
  const perMenteeMap = new Map();
  for (const m of mentees) {
    perMenteeMap.set(String(m.user_id), {
      user_id: m.user_id,
      unique_id: m.unique_id || '-',
      full_name: m.full_name || '-',
      penempatan: m.penempatan || '-',
      hadir: 0,
      terlambat: 0,
      izin: 0,
      sakit: 0,
      alfa: 0,
      total: 0
    });
  }

  for (const r of records) {
    const key = String(r.user_id);
    if (!perMenteeMap.has(key)) {
      perMenteeMap.set(key, {
        user_id: r.user_id,
        unique_id: r.unique_id || '-',
        full_name: r.full_name || '-',
        penempatan: r.penempatan || '-',
        hadir: 0,
        terlambat: 0,
        izin: 0,
        sakit: 0,
        alfa: 0,
        total: 0
      });
    }
    const row = perMenteeMap.get(key);
    row.total += 1;
    const st = String(r.status || '').toLowerCase();
    if (st === 'hadir') row.hadir += 1;
    else if (st === 'terlambat') row.terlambat += 1;
    else if (st === 'izin') row.izin += 1;
    else if (st === 'sakit') row.sakit += 1;
    else if (st === 'alfa' || st === 'alpa') row.alfa += 1;
  }

  // When a specific filter leaves only subset of mentees in records, prioritize active/matching rows
  const menteeSummaryRows = Array.from(perMenteeMap.values()).filter(
    (m) => records.length === 0 || m.total > 0 || filterDescription === 'Semua Anak Didik & Semua Status'
  );

  const summaryTableRowsHtml = menteeSummaryRows.length > 0
    ? menteeSummaryRows.map((m, idx) => {
        const pct = m.total > 0 ? Math.round(((m.hadir + m.terlambat) / m.total) * 100) : 0;
        return `
          <tr>
            <td class="c">${idx + 1}</td>
            <td class="mono">${escapeHtml(m.unique_id)}</td>
            <td class="bold">${escapeHtml(m.full_name)}</td>
            <td>${escapeHtml(m.penempatan || '-')}</td>
            <td class="c bold">${m.hadir}</td>
            <td class="c">${m.terlambat}</td>
            <td class="c">${m.izin}</td>
            <td class="c">${m.sakit}</td>
            <td class="c bold">${m.alfa}</td>
            <td class="c bold">${pct}%</td>
          </tr>
        `;
      }).join('')
    : `<tr><td colspan="10" class="empty">Tidak ada data anak didik pada periode/filter ini.</td></tr>`;

  const sortedRecords = [...records].sort((a, b) =>
    String(a.attendance_date || '').localeCompare(String(b.attendance_date || '')) ||
    String(a.full_name || '').localeCompare(String(b.full_name || ''))
  );

  const detailTableRowsHtml = sortedRecords.length > 0
    ? sortedRecords.map((r, idx) => `
        <tr>
          <td class="c">${idx + 1}</td>
          <td class="nowrap">${escapeHtml(formatDatePrintId(r.attendance_date))}</td>
          <td>
            <div class="bold">${escapeHtml(r.full_name || '-')}</div>
            <div class="sub">${escapeHtml(r.unique_id || '-')}${r.penempatan ? ' • ' + escapeHtml(r.penempatan) : ''}</div>
          </td>
          <td class="c mono nowrap">${escapeHtml(r.check_in_time || '-')}</td>
          <td class="c"><span class="badge ${statusPillClass(r.status)}">${escapeHtml(statusDisplayLabel(r.status))}</span></td>
          <td>
            <div>${escapeHtml(r.notes || '-')}</div>
            ${r.location_address ? `<div class="sub">Lokasi: ${escapeHtml(r.location_address)}</div>` : ''}
          </td>
        </tr>
      `).join('')
    : `<tr><td colspan="6" class="empty">Belum ada catatan presensi harian yang cocok dengan filter.</td></tr>`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Rekap Presensi Anak Didik - ${escapeHtml(periodLabel)}</title>
  <link rel="stylesheet" href="/assets/print-attendance.css" />
</head>
<body>
  <header class="kop">
    <div>
      <div class="kop-brand">BPJS Ketenagakerjaan • Program Pemagangan</div>
      <h1 class="kop-title">${escapeHtml(branchName)}</h1>
      <p class="kop-meta">${escapeHtml(branchAddress)} | Telp. ${escapeHtml(branchPhone)}</p>
    </div>
    <div class="kop-doc-tag">Arsip Resmi Presensi</div>
  </header>

  <section class="doc-heading">
    <h2>Laporan Rekapitulasi Presensi Anak Didik Magang</h2>
    <p>Periode Bulan ${escapeHtml(periodLabel)}</p>
  </section>

  <table class="meta-grid">
    <tr>
      <td class="meta-label">Koordinator / Pembimbing</td>
      <td>: ${escapeHtml(coordName)} (${escapeHtml(coordNpp)})</td>
      <td class="meta-label">Total Anak Didik</td>
      <td>: ${mentees.length} Peserta</td>
    </tr>
    <tr>
      <td class="meta-label">Cakupan Filter Laporan</td>
      <td>: ${escapeHtml(filterDescription)}</td>
      <td class="meta-label">Dicetak Pada</td>
      <td>: ${escapeHtml(printedAtWib)}</td>
    </tr>
  </table>

  <div class="kpi-grid">
    <div class="kpi-card"><div class="kpi-val">${stats.total ?? records.length}</div><div class="kpi-lbl">Total Log</div></div>
    <div class="kpi-card"><div class="kpi-val">${stats.hadir ?? 0}</div><div class="kpi-lbl">Hadir</div></div>
    <div class="kpi-card"><div class="kpi-val">${stats.terlambat ?? 0}</div><div class="kpi-lbl">Terlambat</div></div>
    <div class="kpi-card"><div class="kpi-val">${stats.izin ?? 0}</div><div class="kpi-lbl">Izin</div></div>
    <div class="kpi-card"><div class="kpi-val">${stats.sakit ?? 0}</div><div class="kpi-lbl">Sakit</div></div>
    <div class="kpi-card"><div class="kpi-val">${stats.alpa ?? 0}</div><div class="kpi-lbl">Alfa</div></div>
    <div class="kpi-card"><div class="kpi-val">${stats.rate ?? 0}%</div><div class="kpi-lbl">Kehadiran</div></div>
  </div>

  <div class="section-title">I. Rekapitulasi Kehadiran Per Anak Didik</div>
  <table class="data-table">
    <thead>
      <tr>
        <th class="c col-w-28">No</th>
        <th class="col-w-74">ID Peserta</th>
        <th>Nama Lengkap Anak Didik</th>
        <th>Penempatan</th>
        <th class="c col-w-42">Hadir</th>
        <th class="c col-w-44">Telat</th>
        <th class="c col-w-38">Izin</th>
        <th class="c col-w-40">Sakit</th>
        <th class="c col-w-38">Alfa</th>
        <th class="c col-w-52">% Hadir</th>
      </tr>
    </thead>
    <tbody>
      ${summaryTableRowsHtml}
    </tbody>
  </table>

  <div class="section-title">II. Rincian Log Presensi Harian (${sortedRecords.length} Catatan)</div>
  <table class="data-table">
    <thead>
      <tr>
        <th class="c col-w-28">No</th>
        <th class="col-w-132">Hari &amp; Tanggal</th>
        <th class="col-w-155">Nama &amp; ID Peserta</th>
        <th class="c col-w-62">Jam</th>
        <th class="c col-w-70">Status</th>
        <th>Catatan &amp; Lokasi Presensi</th>
      </tr>
    </thead>
    <tbody>
      ${detailTableRowsHtml}
    </tbody>
  </table>

  <section class="ttd-wrap">
    <div class="ttd-box">
      <div class="ttd-role">Mengetahui,<br />Kepala Kantor Cabang</div>
      <div class="ttd-img-slot">
        ${branchSigSrc ? `<img src="${branchSigSrc}" alt="Tanda Tangan Kepala Cabang" />` : ''}
      </div>
      <div class="ttd-name">${escapeHtml(branchHeadName)}</div>
      <div class="ttd-npp">NPP. ${escapeHtml(branchHeadNpp)}</div>
    </div>
    <div class="ttd-box">
      <div class="ttd-role">Koordinator / Pembimbing Lapangan<br />&nbsp;</div>
      <div class="ttd-img-slot">
        ${mentorSigSrc ? `<img src="${mentorSigSrc}" alt="Tanda Tangan Koordinator" />` : ''}
      </div>
      <div class="ttd-name">${escapeHtml(coordName)}</div>
      <div class="ttd-npp">ID / NPP. ${escapeHtml(coordNpp)}</div>
    </div>
  </section>

  <footer class="doc-footer">
    <span>Dokumen dihasilkan otomatis dari Sistem Monitoring Pemagangan BPJS Ketenagakerjaan</span>
    <span>Waktu Cetak: ${escapeHtml(printedAtWib)}</span>
  </footer>
</body>
</html>`;
}

/**
 * Triggers isolated document printing via hidden srcdoc iframe (no window.print() UI screenshot).
 */
export function triggerIframeDocumentPrint(htmlString) {
  return new Promise((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';

    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        resolve();
      }, 400);
    };

    iframe.onload = () => {
      try {
        const win = iframe.contentWindow;
        if (win) {
          win.addEventListener('afterprint', cleanup, { once: true });
          win.focus();
          win.print();
          // Fallback cleanup for browsers without reliable afterprint on hidden iframes
          setTimeout(cleanup, 60000);
        } else {
          cleanup();
        }
      } catch {
        cleanup();
      }
    };

    iframe.srcdoc = htmlString;
    document.body.appendChild(iframe);
  });
}
