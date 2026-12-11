// server/utils/brochureManager.js
// Dynamic Katalog Brosur & Materi Edukasi BPU BPJS Ketenagakerjaan (100% app_runtime DML-safe).
// Both Administrator (master catalog) and Koordinator (field materials) can add/manage materials.

import { query } from '../db.js';
import cache from './cache.js';

const BROCHURE_META_KEY = 'brochure_materials_meta_v1';

const DEFAULT_OFFICIAL_MATERIALS = [
  {
    title: 'Panduan Lengkap Kepesertaan BPU (Bukan Penerima Upah)',
    category: 'Brosur Resmi',
    target_audience: 'Pekerja Mandiri, UMKM, Ojol, Pedagang, Petani',
    summary:
      'Ringkasan menyeluruh syarat pendaftaran, manfaat JKK + JKM + JHT, dan dasar hukum perlindungan sosial ketenagakerjaan bagi pekerja sektor informal (BPU).',
    accent_theme: 'emerald',
    key_points: [
      'Peserta BPU adalah pekerja yang melakukan kegiatan ekonomi secara mandiri (pedagang, driver ojol, petani, nelayan, dokter praktik, freelancer, pelaku UMKM).',
      'Persyaratan daftar sangat mudah: cukup NIK e-KTP, usia di bawah 65 tahun, nomor HP aktif, dan jenis pekerjaan.',
      'Minimal ikut 2 program wajib BPU: JKK (Jaminan Kecelakaan Kerja) + JKM (Jaminan Kematian); dapat ditambah program tabungan JHT (Jaminan Hari Tua).'
    ],
    content_sections: [
      {
        heading: '1. Siapa Saja yang Termasuk Peserta BPU?',
        body: 'Pekerja Bukan Penerima Upah (BPU) meliputi pemberi kerja mandiri, pekerja di luar hubungan kerja (seperti pengemudi ojek online, pedagang pasar, pekerja konstruksi mandiri, pengrajin, petani, nelayan, konten kreator, konsultan/freelancer), serta pelaku UMKM.'
      },
      {
        heading: '2. Syarat & Dokumen Pendaftaran',
        body: 'Calon peserta cukup menyiapkan e-KTP (NIK valid 16 digit), nomor ponsel/WhatsApp aktif, alamat domisili, jenis pekerjaan/usaha, dan memilih periode pembayaran iuran (1, 3, 6, atau 12 bulan).'
      },
      {
        heading: '3. Manfaat Utama Perlindungan',
        body: 'Perlindungan berlaku sejak iuran pertama terverifikasi lunas: biaya pengobatan kecelakaan kerja tanpa batas sesuai indikasi medis, santunan sementara tidak mampu bekerja (STMB), santunan kematian Rp 42.000.000, serta beasiswa pendidikan hingga Rp 174.000.000 untuk maksimal 2 orang anak.'
      }
    ]
  },
  {
    title: 'Tabel Resmi Tarif Iuran & Manfaat JKK, JKM, JHT BPU (PP 82/2019)',
    category: 'Infografis',
    target_audience: 'Semua Sektor Pekerja BPU & Calon Peserta',
    summary:
      'Rincian resmi skema iuran bulanan BPU mulai Rp 16.800/bulan (JKK + JKM) dan Rp 36.800/bulan (JKK + JKM + JHT) beserta perbandingan nilai manfaat sesuai PP 82 Tahun 2019.',
    accent_theme: 'violet',
    key_points: [
      'Paket 2 Program (JKK + JKM): mulai Rp 16.800/bulan (dasar penghasilan Rp 1 juta: JKK Rp 10.000 + JKM Rp 6.800).',
      'Paket 3 Program Lengkap (JKK + JKM + JHT): mulai Rp 36.800/bulan (tambahan tabungan JHT minimal Rp 20.000/bulan yang berkembang dengan hasil pengembangan).',
      'Pembayaran dapat dipilih per 1 bulan, 3 bulan, 6 bulan, atau 12 bulan sekaligus agar kepesertaan selalu aktif.'
    ],
    content_sections: [
      {
        heading: '1. Rincian Paket Iuran Dasar (Penghasilan s.d. Rp 1.099.000)',
        body: '• JKK (1% dari dasar upah): Rp 10.000 / bulan\n• JKM (Tarif tetap nasional): Rp 6.800 / bulan\n• Total 2 Program (JKK + JKM): Rp 16.800 / bulan\n• Tambahan JHT Opsional (2%): Rp 20.000 / bulan\n• Total 3 Program Lengkap: Rp 36.800 / bulan'
      },
      {
        heading: '2. Perbandingan Manfaat Keuangan (PP 82/2019)',
        body: '• Perawatan & pengobatan JKK: Unlimited sesuai kebutuhan medis di RS/PLKK.\n• Santunan Kematian bukan akibat kerja (JKM): Rp 42.000.000 (Santunan kematian Rp 20 jt + Santunan berkala Rp 12 jt + Biaya pemakaman Rp 10 jt).\n• Santunan Kematian akibat kecelakaan kerja: 48x upah terdaftar + biaya pemakaman Rp 10 jt + santunan berkala Rp 12 jt.\n• Manfaat Beasiswa Pendidikan: hingga Rp 174.000.000 untuk 2 anak dari TK hingga Perguruan Tinggi (setelah masa iur minimal 3 tahun).'
      }
    ]
  },
  {
    title: 'Script Edukasi & Teknik Komunikasi Akuisisi Lapangan BPU',
    category: 'Materi Edukasi Lapangan',
    target_audience: 'Peserta Magang Lapangan & Tim Sosialisasi',
    summary:
      'Panduan pembuka percakapan 2 menit, contoh skrip pendekatan ramah bagi pedagang/driver/UMKM, dan cara menjawab pertanyaan keberatan umum di lapangan.',
    accent_theme: 'amber',
    key_points: [
      'Gunakan pembuka empatik yang dekat dengan risiko kerja harian (contoh: risiko di jalan untuk ojol atau risiko alat kerja bagi pedagang/bengkel).',
      'Analogikan iuran Rp 16.800/bulan setara Rp 560/hari — lebih murah dari segelas air mineral, namun melindungi keluarga hingga puluhan juta rupiah.',
      'Selalu dokumentasikan foto sosialisasi yang sopan dan minta izin calon peserta sebelum mencatat data NIK.'
    ],
    content_sections: [
      {
        heading: '1. Skrip Pembuka 30 Detik (Ramah & Tidak Memaksa)',
        body: '"Selamat pagi Pak/Bu, perkenalkan saya [Nama] dari tim edukasi magang BPJS Ketenagakerjaan Cabang Medan. Boleh minta waktu 2 menit? Kami sedang mensosialisasikan program perlindungan pekerja mandiri dari pemerintah — khusus pedagang/driver/pekerja usaha sendiri — dengan iuran mulai Rp 16.800 per bulan sudah dilindungi kecelakaan kerja dan santunan keluarga."'
      },
      {
        heading: '2. Cara Menjawab Keberatan Umum Calon Peserta',
        body: '• "Saya sudah punya BPJS Kesehatan" -> Jelaskan bedanya: BPJS Kesehatan untuk sakit umum, sedangkan BPJS Ketenagakerjaan melindungi risiko kecelakaan saat berangkat/bekerja/pulang kerja + santunan uang tunai ketika tidak bisa bekerja dan santunan kematian Rp 42 juta untuk keluarga.\n• "Takut ribet bayarnya" -> Bayar bisa di Indomaret, Alfamart, BRILink, Agen46, QRIS, maupun aplikasi JMO di HP.'
      },
      {
        heading: '3. Alur Pencatatan di Sistem Intelly BPJSTK',
        body: '1) Catat prospek baru -> status awal otomatis PERCOBAAN DAFTAR (masuk progres Kunjungan BPU).\n2) Setelah calon peserta membayar iuran pertama -> unggah foto/PDF struk pembayaran -> status berubah menjadi MENUNGGU VERIFIKASI.\n3) Setelah Koordinator menyetujui bukti -> status menjadi SUDAH DAFTAR dan masuk ke progres Akuisisi BPU.'
      }
    ]
  },
  {
    title: 'Panduan Pendaftaran & Kanal Pembayaran Iuran Digital (JMO, QRIS, Retail)',
    category: 'Infografis',
    target_audience: 'Peserta Magang & Calon Peserta BPU',
    summary:
      'Langkah praktis aktivasi akun JMO (Jamsostek Mobile), pembuatan kode bayar iuran BPU, dan daftar lengkap kanal pembayaran resmi yang sah.',
    accent_theme: 'cyan',
    key_points: [
      'Pendaftaran & cek kepesertaan aktif dapat dilakukan langsung melalui aplikasi resmi JMO (Play Store / App Store) atau situs resmi bpjsketenagakerjaan.go.id.',
      'Kode iuran resmi dapat dibayarkan melalui Virtual Account Bank Himbara (BRI, BNI, Mandiri, BTN), BCA, QRIS/e-Wallet (OVO, GoPay, DANA, ShopeePay), serta gerai Indomaret, Alfamart, dan Kantor Pos.',
      'Simpan struk digital atau tangkapan layar transfer berstatus BERHASIL untuk diunggah pada menu Akuisisi BPU.'
    ],
    content_sections: [
      {
        heading: '1. Langkah Pendaftaran via JMO (Jamsostek Mobile)',
        body: '1) Unduh aplikasi JMO dan pilih menu "Pendaftaran Peserta" -> "Bukan Penerima Upah (BPU)".\n2) Masukkan NIK e-KTP, nama lengkap, tanggal lahir, dan kode verifikasi email/OTP.\n3) Pilih jenis pekerjaan, lokasi kerja, pilihan program (JKK+JKM atau +JHT), serta periode bayar.\n4) Sistem menerbitkan Kode Iuran yang berlaku untuk segera dibayarkan.'
      },
      {
        heading: '2. Daftar Kanal Pembayaran Resmi',
        body: '• Mobile Banking & ATM: BRI, BNI, Bank Mandiri, BTN, BCA, BSI.\n• Gerai Retail & Agen: Indomaret, Alfamart, Agen BRILink, Agen46, Agen Mandiri, Kantor Pos.\n• Dompet Digital & E-Commerce: QRIS, DANA, GoPay, LinkAja, Tokopedia, Shopee, Bukalapak.'
      }
    ]
  },
  {
    title: 'Prosedur Klaim JKK (Kecelakaan Kerja) & JKM (Kematian) Peserta BPU',
    category: 'Panduan Klaim & Teknis',
    target_audience: 'Peserta BPU, Ahli Waris, & Edukator Lapangan',
    summary:
      'Alur resmi penanganan darurat ke PLKK (Pusat Layanan Kecelakaan Kerja), batas waktu pelaporan 2x24 jam, dan dokumen pengajuan klaim JKM melalui Lapak Asik.',
    accent_theme: 'rose',
    key_points: [
      'Jika terjadi kecelakaan kerja, peserta cukup menunjukkan kartu kepesertaan (fisik atau kartu digital JMO) dan e-KTP di rumah sakit/klinik jaringan PLKK terdekat.',
      'Pelaporan kecelakaan kerja tahap I dilakukan maksimal 2x24 jam sejak kejadian.',
      'Klaim JKM ahli waris dapat diajukan melalui kanal Lapak Asik (lapakasik.bpjsketenagakerjaan.go.id) atau datang langsung ke kantor cabang dengan membawa surat keterangan kematian & KK.'
    ],
    content_sections: [
      {
        heading: '1. Alur Klaim Kecelakaan Kerja (JKK)',
        body: '• Bawa peserta ke fasilitas kesehatan PLKK (RSUD / RS Swasta / Klinik rekanan BPJSTK) dengan menunjukkan kartu peserta/JMO + KTP.\n• Laporkan kronologi kejadian dalam 2x24 jam (tahap I) dan lengkapi formulir medis setelah sembuh/selesai perawatan (tahap II) untuk pencairan santunan STMB atau cacat.'
      },
      {
        heading: '2. Dokumen Pengajuan Klaim JKM (Ahli Waris)',
        body: '1) Kartu Peserta BPJS Ketenagakerjaan (fisik/digital JMO).\n2) e-KTP peserta yang meninggal dan e-KTP ahli waris.\n3) Akta / Surat Keterangan Kematian dari Kelurahan/RS.\n4) Kartu Keluarga (KK) terbaru & Buku Nikah (jika pasangan) atau surat keterangan ahli waris.\n5) Buku rekening tabungan aktif milik ahli waris.'
      }
    ]
  },
  {
    title: 'Panduan Kunjungan Perusahaan PU (Pemberi Upah) & Etika Lapangan',
    category: 'Materi Edukasi Lapangan',
    target_audience: 'Peserta Magang & Koordinator Pembimbing',
    summary:
      'Standar persiapan kunjungan ke perusahaan Pemberi Upah (PU), tata cara penyampaian surat tugas, pencatatan PIC HRD, dan pelaporan bukti di menu Penugasan PU.',
    accent_theme: 'emerald',
    key_points: [
      'Selalu unduh dan bawa surat tugas/lampiran resmi dari menu Penugasan PU sebelum berangkat mengunjungi perusahaan target.',
      'Gunakan pakaian rapi, ID Card Digital / identitas magang BPJSTK, dan sampaikan maksud kunjungan secara profesional kepada resepsionis atau bagian HRD/Personalia.',
      'Catat ringkasan hasil pertemuan (nama PIC, jumlah karyawan, status kepesertaan PU) dan unggah foto dokumentasi kunjungan agar Koordinator dapat memverifikasi +1 Kunjungan PU.'
    ],
    content_sections: [
      {
        heading: '1. Persiapan Sebelum Kunjungan PU',
        body: 'Periksa nama perusahaan, alamat lengkap, perihal, dan rincian instruksi pada menu Penugasan PU. Pastikan lampiran dari Koordinator telah diunduh dan siapkan brosur perbandingan program BPJSTK.'
      },
      {
        heading: '2. Saat Pertemuan di Lokasi Perusahaan',
        body: 'Perkenalkan diri secara resmi sebagai peserta magang binaan BPJS Ketenagakerjaan, sampaikan tujuan sosialisasi atau pendataan kepesertaan Pemberi Upah, dengarkan kendala perusahaan, dan catat kontak PIC yang dapat ditindaklanjuti oleh Account Representative/Koordinator.'
      }
    ]
  }
];

async function readMetaStore() {
  try {
    const res = await query(
      `SELECT setting_value FROM system_settings WHERE setting_key = $1 LIMIT 1`,
      [BROCHURE_META_KEY]
    );
    const raw = res.rows[0]?.setting_value;
    if (!raw) return { seeded_v1: false, items: {} };
    const parsed = JSON.parse(raw);
    return {
      seeded_v1: Boolean(parsed?.seeded_v1),
      items: parsed?.items && typeof parsed.items === 'object' ? parsed.items : {}
    };
  } catch {
    return { seeded_v1: false, items: {} };
  }
}

async function writeMetaStore(store, actorId = null) {
  await query(
    `INSERT INTO system_settings (setting_key, setting_value, description, updated_at, updated_by)
     VALUES ($1, $2, 'Metadata konten lengkap & lampiran Katalog Brosur BPU', CURRENT_TIMESTAMP, $3)
     ON CONFLICT (setting_key) DO UPDATE SET
       setting_value = EXCLUDED.setting_value,
       updated_at = CURRENT_TIMESTAMP,
       updated_by = EXCLUDED.updated_by`,
    [BROCHURE_META_KEY, JSON.stringify(store), actorId]
  );
}

/**
 * Stores uploaded brochure file (PDF/image/DOCX Data URI) in `documents` under private category
 * `katalog_brosur_bpu` so it works reliably under app_runtime without external bucket dependency.
 */
async function saveBrochureAttachment({ userId, fileName, fileDataUri, title }) {
  if (!fileName || !fileDataUri) return null;

  let inferredType = 'PDF';
  if (fileDataUri.startsWith('data:')) {
    const semi = fileDataUri.indexOf(';');
    if (semi > 5) {
      inferredType = (fileDataUri.slice(5, semi).split('/')[1] || 'PDF').toUpperCase().slice(0, 50);
    }
  } else if (fileName.includes('.')) {
    inferredType = fileName.split('.').pop().toUpperCase().slice(0, 50);
  }

  const b64Part = fileDataUri.includes(',') ? fileDataUri.split(',')[1] : fileDataUri;
  const sizeKb = Math.max(1, Math.round(Buffer.byteLength(b64Part, 'base64') / 1024));

  const ins = await query(
    `INSERT INTO documents (
       user_id, file_name, file_path, file_type, file_size_kb,
       category, description, status, download_count, file_data, uploaded_at
     ) VALUES ($1, $2, $3, $4, $5, 'katalog_brosur_bpu', $6, 'Disetujui', 0, $7, CURRENT_TIMESTAMP)
     RETURNING document_id, file_name, file_type, file_size_kb`,
    [userId, fileName.slice(0, 250), '/api/brochures/attachment', inferredType, sizeKb, `Katalog Brosur BPU: ${title}`, fileDataUri]
  );

  const row = ins.rows[0];
  await query(
    `UPDATE documents SET file_path = $1 WHERE document_id = $2`,
    [`/api/brochures/attachment/${row.document_id}`, row.document_id]
  ).catch(() => {});

  return {
    document_id: row.document_id,
    file_name: row.file_name,
    file_type: row.file_type,
    file_size_kb: row.file_size_kb
  };
}

/**
 * Ensures the official 6 BPJSTK BPU curriculum materials are seeded once into `digital_brochures`.
 */
export async function ensureOfficialBrochuresSeeded() {
  const store = await readMetaStore();
  const existingRes = await query(`SELECT brochure_id, title FROM digital_brochures WHERE is_active = TRUE`);
  const existingTitles = new Set(existingRes.rows.map((r) => String(r.title || '').trim().toLowerCase()));

  if (store.seeded_v1 && existingRes.rows.length > 0) {
    return store;
  }

  let changed = false;
  for (const tpl of DEFAULT_OFFICIAL_MATERIALS) {
    if (existingTitles.has(tpl.title.trim().toLowerCase())) continue;

    const ins = await query(
      `INSERT INTO digital_brochures (title, category, target_audience, summary, file_url, thumbnail_url, is_active)
       VALUES ($1, $2, $3, $4, $5, NULL, TRUE)
       RETURNING brochure_id`,
      [tpl.title, tpl.category, tpl.target_audience, tpl.summary, 'internal://material']
    );
    const bid = ins.rows[0].brochure_id;
    await query(
      `UPDATE digital_brochures SET file_url = $1 WHERE brochure_id = $2`,
      [`/api/brochures/${bid}/file`, bid]
    );

    store.items[String(bid)] = {
      accent_theme: tpl.accent_theme,
      key_points: tpl.key_points,
      content_sections: tpl.content_sections,
      is_official_seed: true,
      created_by: null,
      created_by_name: 'BPJS Ketenagakerjaan (Materi Resmi)',
      created_by_role: 'Administrator',
      updated_at: new Date().toISOString()
    };
    changed = true;
  }

  if (!store.seeded_v1 || changed) {
    store.seeded_v1 = true;
    await writeMetaStore(store, null);
    cache.del('sys_digital_brochures');
  }
  return store;
}

export async function listHydratedBrochures() {
  const store = await ensureOfficialBrochuresSeeded();
  const res = await query(
    `SELECT * FROM digital_brochures WHERE is_active = TRUE ORDER BY brochure_id DESC`
  );

  return res.rows.map((row) => {
    const meta = store.items[String(row.brochure_id)] || {};
    return {
      ...row,
      accent_theme: meta.accent_theme || 'emerald',
      key_points: Array.isArray(meta.key_points) ? meta.key_points : [],
      content_sections: Array.isArray(meta.content_sections) ? meta.content_sections : [],
      content_body: meta.content_body || '',
      document_id: meta.document_id || null,
      file_name: meta.file_name || null,
      file_type: meta.file_type || null,
      file_size_kb: meta.file_size_kb || null,
      created_by: meta.created_by || null,
      created_by_name: meta.created_by_name || 'BPJS Ketenagakerjaan',
      created_by_role: meta.created_by_role || 'Administrator',
      is_official_seed: Boolean(meta.is_official_seed)
    };
  });
}

export async function createBrochureMaterial({
  actor,
  title,
  category,
  target_audience,
  summary,
  content_body,
  key_points,
  file_url,
  thumbnail_url,
  accent_theme,
  attachment
}) {
  const cleanTitle = String(title || '').trim();
  const cleanSummary = String(summary || '').trim();
  const cleanBody = String(content_body || '').trim();
  const cleanUrl = String(file_url || '').trim();

  let docInfo = null;
  if (attachment?.file_data && attachment?.file_name) {
    docInfo = await saveBrochureAttachment({
      userId: actor.user_id,
      fileName: attachment.file_name,
      fileDataUri: attachment.file_data,
      title: cleanTitle
    });
  }

  const resolvedUrl = docInfo
    ? `/api/brochures/attachment/${docInfo.document_id}`
    : cleanUrl || 'internal://material';

  const ins = await query(
    `INSERT INTO digital_brochures (title, category, target_audience, summary, file_url, thumbnail_url, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, TRUE)
     RETURNING *`,
    [
      cleanTitle,
      String(category || 'Brosur Resmi').trim(),
      String(target_audience || 'Pekerja Mandiri / BPU').trim(),
      cleanSummary || cleanBody.slice(0, 220) || null,
      resolvedUrl,
      thumbnail_url ? String(thumbnail_url).trim() : null
    ]
  );

  const row = ins.rows[0];
  if (resolvedUrl === 'internal://material') {
    await query(`UPDATE digital_brochures SET file_url = $1 WHERE brochure_id = $2`, [
      `/api/brochures/${row.brochure_id}/file`,
      row.brochure_id
    ]);
    row.file_url = `/api/brochures/${row.brochure_id}/file`;
  }

  const parsedPoints = Array.isArray(key_points)
    ? key_points.map((p) => String(p).trim()).filter(Boolean)
    : typeof key_points === 'string'
      ? key_points.split('\n').map((p) => p.replace(/^[-•*]\s*/, '').trim()).filter(Boolean)
      : [];

  const contentSections = cleanBody
    ? cleanBody.split(/\n{2,}/).map((block, idx) => ({
        heading: idx === 0 ? 'Penjelasan Materi' : `Bagian ${idx + 1}`,
        body: block.trim()
      }))
    : [];

  const store = await readMetaStore();
  store.items[String(row.brochure_id)] = {
    accent_theme: accent_theme || 'emerald',
    key_points: parsedPoints,
    content_sections: contentSections,
    content_body: cleanBody,
    document_id: docInfo?.document_id || null,
    file_name: docInfo?.file_name || null,
    file_type: docInfo?.file_type || null,
    file_size_kb: docInfo?.file_size_kb || null,
    created_by: actor.user_id,
    created_by_name: actor.full_name || (actor.role_id === 3 ? 'Administrator' : 'Koordinator'),
    created_by_role: actor.role || (actor.role_id === 3 ? 'Administrator' : 'Koordinator'),
    is_official_seed: false,
    updated_at: new Date().toISOString()
  };

  await writeMetaStore(store, actor.user_id);
  cache.del('sys_digital_brochures');

  return {
    ...row,
    ...store.items[String(row.brochure_id)]
  };
}

export async function updateBrochureMaterial({
  brochureId,
  actor,
  title,
  category,
  target_audience,
  summary,
  content_body,
  key_points,
  file_url,
  thumbnail_url,
  accent_theme,
  attachment
}) {
  const existingRes = await query(`SELECT * FROM digital_brochures WHERE brochure_id = $1 AND is_active = TRUE LIMIT 1`, [brochureId]);
  if (existingRes.rows.length === 0) return { error: 'Materi tidak ditemukan.', status: 404 };

  const store = await readMetaStore();
  const prevMeta = store.items[String(brochureId)] || {};
  const isAdmin = actor.role === 'Administrator' || actor.role_id === 3;

  // Koordinator can edit materials they created (or non-admin-locked items they own); Admin can edit everything
  if (!isAdmin && Number(prevMeta.created_by) !== Number(actor.user_id)) {
    return {
      error: 'Akses dilarang. Koordinator hanya dapat mengedit materi yang ditambahkan oleh akun Anda sendiri; materi master resmi dikelola oleh Administrator.',
      status: 403
    };
  }

  let docInfo = prevMeta.document_id
    ? {
        document_id: prevMeta.document_id,
        file_name: prevMeta.file_name,
        file_type: prevMeta.file_type,
        file_size_kb: prevMeta.file_size_kb
      }
    : null;

  if (attachment?.file_data && attachment?.file_name) {
    docInfo = await saveBrochureAttachment({
      userId: actor.user_id,
      fileName: attachment.file_name,
      fileDataUri: attachment.file_data,
      title: title || existingRes.rows[0].title
    });
  }

  const nextFileUrl = docInfo
    ? `/api/brochures/attachment/${docInfo.document_id}`
    : (file_url !== undefined && String(file_url).trim() ? String(file_url).trim() : existingRes.rows[0].file_url);

  const upd = await query(
    `UPDATE digital_brochures
     SET title = COALESCE($1, title),
         category = COALESCE($2, category),
         target_audience = COALESCE($3, target_audience),
         summary = COALESCE($4, summary),
         file_url = COALESCE($5, file_url),
         thumbnail_url = COALESCE($6, thumbnail_url)
     WHERE brochure_id = $7
     RETURNING *`,
    [
      title ? String(title).trim() : null,
      category ? String(category).trim() : null,
      target_audience ? String(target_audience).trim() : null,
      summary !== undefined ? String(summary).trim() : null,
      nextFileUrl,
      thumbnail_url !== undefined ? (String(thumbnail_url).trim() || null) : null,
      brochureId
    ]
  );

  const cleanBody = content_body !== undefined ? String(content_body).trim() : (prevMeta.content_body || '');
  const parsedPoints =
    key_points !== undefined
      ? Array.isArray(key_points)
        ? key_points.map((p) => String(p).trim()).filter(Boolean)
        : String(key_points).split('\n').map((p) => p.replace(/^[-•*]\s*/, '').trim()).filter(Boolean)
      : (prevMeta.key_points || []);

  const contentSections =
    content_body !== undefined
      ? cleanBody
        ? cleanBody.split(/\n{2,}/).map((block, idx) => ({
            heading: idx === 0 ? 'Penjelasan Materi' : `Bagian ${idx + 1}`,
            body: block.trim()
          }))
        : []
      : (prevMeta.content_sections || []);

  store.items[String(brochureId)] = {
    ...prevMeta,
    accent_theme: accent_theme || prevMeta.accent_theme || 'emerald',
    key_points: parsedPoints,
    content_sections: contentSections,
    content_body: cleanBody,
    document_id: docInfo?.document_id || null,
    file_name: docInfo?.file_name || null,
    file_type: docInfo?.file_type || null,
    file_size_kb: docInfo?.file_size_kb || null,
    updated_at: new Date().toISOString()
  };

  await writeMetaStore(store, actor.user_id);
  cache.del('sys_digital_brochures');

  return { data: { ...upd.rows[0], ...store.items[String(brochureId)] } };
}

export async function deleteBrochureMaterial({ brochureId, actor }) {
  const existingRes = await query(`SELECT brochure_id, title FROM digital_brochures WHERE brochure_id = $1 AND is_active = TRUE LIMIT 1`, [brochureId]);
  if (existingRes.rows.length === 0) return { error: 'Materi tidak ditemukan.', status: 404 };

  const store = await readMetaStore();
  const prevMeta = store.items[String(brochureId)] || {};
  const isAdmin = actor.role === 'Administrator' || actor.role_id === 3;

  if (!isAdmin && Number(prevMeta.created_by) !== Number(actor.user_id)) {
    return {
      error: 'Akses dilarang. Anda hanya dapat menghapus materi yang Anda tambahkan sendiri.',
      status: 403
    };
  }

  await query(`UPDATE digital_brochures SET is_active = FALSE WHERE brochure_id = $1`, [brochureId]);
  cache.del('sys_digital_brochures');
  return { deleted: existingRes.rows[0] };
}

export function buildPrintableBrochureHtml(item) {
  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const pointsHtml = (item.key_points || [])
    .map((pt) => `<li style="margin-bottom:6px;">${esc(pt)}</li>`)
    .join('');

  const sectionsHtml = (item.content_sections || [])
    .map(
      (sec) => `
      <div style="margin-top:18px;padding:16px;border:1px solid #d1d5db;border-radius:12px;background:#f9fafb;">
        <h2 style="margin:0 0 8px 0;font-size:15px;color:#065f46;">${esc(sec.heading)}</h2>
        <p style="margin:0;font-size:13px;line-height:1.65;white-space:pre-line;color:#1f2937;">${esc(sec.body)}</p>
      </div>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${esc(item.title)} — BPJS Ketenagakerjaan BPU</title>
</head>
<body style="font-family:Segoe UI,Arial,sans-serif;max-width:780px;margin:24px auto;padding:0 20px;color:#111827;">
  <div style="border-bottom:3px solid #008F4C;padding-bottom:14px;margin-bottom:18px;">
    <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#008F4C;">
      BPJS Ketenagakerjaan • ${esc(item.category)}
    </div>
    <h1 style="margin:6px 0 6px 0;font-size:22px;color:#111827;">${esc(item.title)}</h1>
    <div style="font-size:12px;color:#4b5563;">
      Target Audiens: <strong>${esc(item.target_audience || 'Pekerja Mandiri / BPU')}</strong> • Kontributor: ${esc(item.created_by_name || 'BPJS Ketenagakerjaan')}
    </div>
  </div>
  ${item.summary ? `<p style="font-size:14px;line-height:1.6;color:#374151;background:#ecfdf5;padding:12px 14px;border-radius:10px;border-left:4px solid #008F4C;">${esc(item.summary)}</p>` : ''}
  ${pointsHtml ? `<h3 style="margin-top:18px;font-size:14px;color:#111827;">Poin Kunci Materi</h3><ul style="font-size:13px;line-height:1.6;padding-left:20px;color:#1f2937;">${pointsHtml}</ul>` : ''}
  ${sectionsHtml}
  <div style="margin-top:26px;padding-top:12px;border-top:1px solid #e5e7eb;font-size:11px;color:#6b7280;">
    Materi Edukasi Digital Intelly BPJSTK — Dapat dicetak (Ctrl+P / Save as PDF) untuk keperluan sosialisasi lapangan.
  </div>
</body>
</html>`;
}
