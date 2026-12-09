// server/utils/nationalHolidays.js
// Official Indonesian National Holidays & Joint Leave (SKB 3 Menteri: Menag, Menaker, MenPANRB)
// Auto-integrated into the database while preserving full manual Admin holiday management.

import { query } from '../db.js';

const SKB_2026_REF = 'SKB 3 Menteri tentang HARI LIBUR NASIONAL DAN CUTI BERSAMA TAHUN 2026';
const SKB_2027_REF = 'SKB 3 Menteri tentang HARI LIBUR NASIONAL DAN CUTI BERSAMA TAHUN 2027';
const OFFICIAL_SOURCE = 'Ditetapkan oleh Pemerintah (Kemnaker)';
const OFFICIAL_SCOPE = 'Nasional';
const DEFAULT_ATTENDANCE_NOTE = 'Kehadiran dan laporan harian tidak perlu diisi.';

/**
 * Official SKB 3 Menteri Tahun 2026
 * Nomor 1497 Tahun 2025, Nomor 2 Tahun 2025, Nomor 5 Tahun 2025 (19 September 2025)
 * 17 Hari Libur Nasional + 8 Hari Cuti Bersama = 25 Hari
 */
const OFFICIAL_HOLIDAYS_2026 = [
  // 17 Hari Libur Nasional 2026
  { date: '2026-01-01', name: 'Tahun Baru 2026 Masehi', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-01-16', name: 'Isra Mikraj Nabi Muhammad SAW', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-02-17', name: 'Tahun Baru Imlek 2577 Kongzili', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-03-19', name: 'Hari Suci Nyepi (Tahun Baru Saka 1948)', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-03-21', name: 'Hari Raya Idulfitri 1447 Hijriah', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-03-22', name: 'Hari Raya Idulfitri 1447 Hijriah', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-04-03', name: 'Wafat Yesus Kristus', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-04-05', name: 'Kebangkitan Yesus Kristus (Paskah)', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-05-01', name: 'Hari Buruh Internasional', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-05-14', name: 'Kenaikan Yesus Kristus', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-05-27', name: 'Hari Raya Iduladha 1447 Hijriah', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-05-31', name: 'Hari Raya Waisak 2570 BE', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-06-01', name: 'Hari Lahir Pancasila', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-06-16', name: '1 Muharam Tahun Baru Islam 1448 Hijriah', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-08-17', name: 'Proklamasi Kemerdekaan Republik Indonesia', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-08-25', name: 'Maulid Nabi Muhammad SAW', type: 'Hari Libur Nasional', ref: SKB_2026_REF },
  { date: '2026-12-25', name: 'Kelahiran Yesus Kristus', type: 'Hari Libur Nasional', ref: SKB_2026_REF },

  // 8 Hari Cuti Bersama 2026
  { date: '2026-02-16', name: 'Tahun Baru Imlek 2577 Kongzili', type: 'Cuti Bersama', ref: SKB_2026_REF },
  { date: '2026-03-18', name: 'Hari Suci Nyepi (Tahun Baru Saka 1948)', type: 'Cuti Bersama', ref: SKB_2026_REF },
  { date: '2026-03-20', name: 'Hari Raya Idulfitri 1447 Hijriah', type: 'Cuti Bersama', ref: SKB_2026_REF },
  { date: '2026-03-23', name: 'Hari Raya Idulfitri 1447 Hijriah', type: 'Cuti Bersama', ref: SKB_2026_REF },
  { date: '2026-03-24', name: 'Hari Raya Idulfitri 1447 Hijriah', type: 'Cuti Bersama', ref: SKB_2026_REF },
  { date: '2026-05-15', name: 'Kenaikan Yesus Kristus', type: 'Cuti Bersama', ref: SKB_2026_REF },
  { date: '2026-05-28', name: 'Hari Raya Iduladha 1447 Hijriah', type: 'Cuti Bersama', ref: SKB_2026_REF },
  { date: '2026-12-24', name: 'Kelahiran Yesus Kristus', type: 'Cuti Bersama', ref: SKB_2026_REF },
];

/**
 * Official SKB 3 Menteri Tahun 2027
 * Nomor 1205 Tahun 2026, Nomor 3 Tahun 2026, Nomor 2 Tahun 2026
 * 18 Hari Libur Nasional + 8 Hari Cuti Bersama = 26 Hari
 */
const OFFICIAL_HOLIDAYS_2027 = [
  // 18 Hari Libur Nasional 2027
  { date: '2027-01-01', name: 'Tahun Baru 2027 Masehi', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-01-05', name: 'Isra Mikraj Nabi Muhammad SAW 1448 Hijriah', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-02-06', name: 'Tahun Baru Imlek 2578 Kongzili', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-03-08', name: 'Hari Suci Nyepi (Tahun Baru Saka 1949)', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-03-10', name: 'Hari Raya Idulfitri 1448 Hijriah', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-03-11', name: 'Hari Raya Idulfitri 1448 Hijriah', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-03-26', name: 'Wafat Yesus Kristus', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-03-28', name: 'Hari Kebangkitan Yesus Kristus (Paskah)', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-05-01', name: 'Hari Buruh Internasional', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-05-06', name: 'Kenaikan Yesus Kristus', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-05-17', name: 'Hari Raya Iduladha 1448 Hijriah', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-05-20', name: 'Hari Raya Waisak 2571 BE', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-06-01', name: 'Hari Lahir Pancasila', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-06-06', name: '1 Muharam Tahun Baru Islam 1449 Hijriah', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-08-15', name: 'Maulid Nabi Muhammad SAW', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-08-17', name: 'Proklamasi Kemerdekaan Republik Indonesia', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-12-25', name: 'Kelahiran Yesus Kristus', type: 'Hari Libur Nasional', ref: SKB_2027_REF },
  { date: '2027-12-26', name: 'Isra Mikraj Nabi Muhammad SAW 1449 Hijriah', type: 'Hari Libur Nasional', ref: SKB_2027_REF },

  // 8 Hari Cuti Bersama 2027
  { date: '2027-02-05', name: 'Tahun Baru Imlek 2578 Kongzili', type: 'Cuti Bersama', ref: SKB_2027_REF },
  { date: '2027-03-09', name: 'Hari Raya Idulfitri 1448 Hijriah', type: 'Cuti Bersama', ref: SKB_2027_REF },
  { date: '2027-03-12', name: 'Hari Raya Idulfitri 1448 Hijriah', type: 'Cuti Bersama', ref: SKB_2027_REF },
  { date: '2027-03-15', name: 'Hari Raya Idulfitri 1448 Hijriah', type: 'Cuti Bersama', ref: SKB_2027_REF },
  { date: '2027-03-25', name: 'Wafat Yesus Kristus', type: 'Cuti Bersama', ref: SKB_2027_REF },
  { date: '2027-05-18', name: 'Hari Raya Iduladha 1448 Hijriah', type: 'Cuti Bersama', ref: SKB_2027_REF },
  { date: '2027-05-19', name: 'Hari Raya Waisak 2571 BE', type: 'Cuti Bersama', ref: SKB_2027_REF },
  { date: '2027-12-24', name: 'Kelahiran Yesus Kristus', type: 'Cuti Bersama', ref: SKB_2027_REF },
];

export const OFFICIAL_HOLIDAYS = [...OFFICIAL_HOLIDAYS_2026, ...OFFICIAL_HOLIDAYS_2027].sort((a, b) =>
  a.date.localeCompare(b.date)
);

const OFFICIAL_MAP = new Map(OFFICIAL_HOLIDAYS.map((h) => [h.date, h]));

const DISMISSED_KEY = 'dismissed_official_holidays';
let lastSyncAt = 0;
const SYNC_TTL_MS = 10 * 60 * 1000; // Re-verify at most once every 10 minutes per warm instance

export function toIsoDateStr(val) {
  if (!val) return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
    return val.trim();
  }
  const d = val instanceof Date ? val : new Date(val);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

/**
 * Formats any DB holiday row with standardized official metadata fields.
 */
export function enrichHolidayRow(row) {
  const isoDate = toIsoDateStr(row.holiday_date);
  const official = OFFICIAL_MAP.get(isoDate);
  const isManualOverride = Boolean(row.created_by);
  const isOfficial = Boolean(official) && !isManualOverride;

  const year = isoDate ? isoDate.slice(0, 4) : '2026';
  const holidayType = official ? official.type : 'Hari Libur';

  return {
    ...row,
    holiday_date: isoDate || row.holiday_date,
    holiday_name: isOfficial ? official.name : row.holiday_name,
    holiday_badge: 'Hari Libur',
    holiday_type: holidayType,
    source: isOfficial ? OFFICIAL_SOURCE : (row.created_by_name ? `Input Manual Admin (${row.created_by_name})` : 'Input Manual Administrator'),
    scope: isOfficial ? OFFICIAL_SCOPE : 'Internal / Khusus',
    description: isOfficial
      ? official.ref
      : (row.description || `Ketetapan Hari Libur Tahun ${year}`),
    custom_message: isOfficial
      ? DEFAULT_ATTENDANCE_NOTE
      : (row.custom_message || DEFAULT_ATTENDANCE_NOTE),
    attendance_note: isOfficial
      ? DEFAULT_ATTENDANCE_NOTE
      : (row.custom_message || DEFAULT_ATTENDANCE_NOTE),
    is_official: isOfficial
  };
}

async function getDismissedOfficialDates() {
  try {
    const res = await query(
      `SELECT setting_value FROM system_settings WHERE setting_key = $1 LIMIT 1`,
      [DISMISSED_KEY]
    );
    const raw = res.rows[0]?.setting_value;
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export async function markOfficialHolidayDismissed(isoDate) {
  if (!OFFICIAL_MAP.has(isoDate)) return;
  try {
    const set = await getDismissedOfficialDates();
    set.add(isoDate);
    await query(
      `INSERT INTO system_settings (setting_key, setting_value, description, updated_at)
       VALUES ($1, $2, 'Daftar tanggal libur resmi SKB yang dihapus manual oleh Admin', CURRENT_TIMESTAMP)
       ON CONFLICT (setting_key) DO UPDATE SET setting_value = $2, updated_at = CURRENT_TIMESTAMP`,
      [DISMISSED_KEY, JSON.stringify([...set])]
    );
  } catch (err) {
    console.warn('Could not persist dismissed official holiday:', err.message);
  }
}

export async function clearDismissedOfficialDate(isoDate) {
  if (!OFFICIAL_MAP.has(isoDate)) return;
  try {
    const set = await getDismissedOfficialDates();
    if (!set.has(isoDate)) return;
    set.delete(isoDate);
    await query(
      `INSERT INTO system_settings (setting_key, setting_value, description, updated_at)
       VALUES ($1, $2, 'Daftar tanggal libur resmi SKB yang dihapus manual oleh Admin', CURRENT_TIMESTAMP)
       ON CONFLICT (setting_key) DO UPDATE SET setting_value = $2, updated_at = CURRENT_TIMESTAMP`,
      [DISMISSED_KEY, JSON.stringify([...set])]
    );
  } catch {
    // ignore
  }
}

/**
 * Automatically ensures all official SKB 3 Menteri (2026 & 2027) holidays exist in DB.
 * - Preserves manual Admin holidays (created_by IS NOT NULL).
 * - Respects dates explicitly deleted by Admin unless forceRestore = true.
 * - Uses only standard DML (INSERT/UPDATE/SELECT), 100% compatible with app_runtime role.
 */
export async function ensureOfficialHolidaysSynced({ forceRestore = false } = {}) {
  const now = Date.now();
  if (!forceRestore && lastSyncAt && now - lastSyncAt < SYNC_TTL_MS) {
    return { synced: 0, skippedCache: true };
  }

  try {
    if (forceRestore) {
      await query(
        `DELETE FROM system_settings WHERE setting_key = $1`,
        [DISMISSED_KEY]
      ).catch(() => {});
    }

    const dismissed = forceRestore ? new Set() : await getDismissedOfficialDates();
    const toSync = OFFICIAL_HOLIDAYS.filter((h) => !dismissed.has(h.date));

    if (toSync.length === 0) {
      lastSyncAt = now;
      return { synced: 0 };
    }

    const dates = toSync.map((h) => h.date);
    const names = toSync.map((h) => h.name);
    const descs = toSync.map((h) => h.ref);
    const msgs = toSync.map(() => DEFAULT_ATTENDANCE_NOTE);

    // Insert missing official holidays and normalize legacy system-seeded rows (created_by IS NULL)
    // without touching any Admin-authored manual rows (created_by IS NOT NULL).
    const res = await query(
      `INSERT INTO holidays (holiday_date, holiday_name, description, custom_message, created_by, created_at, updated_at)
       SELECT v.hdate, v.hname, v.hdesc, v.hmsg, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
       FROM UNNEST($1::date[], $2::text[], $3::text[], $4::text[]) AS v(hdate, hname, hdesc, hmsg)
       ON CONFLICT (holiday_date) DO UPDATE SET
         holiday_name = EXCLUDED.holiday_name,
         description = EXCLUDED.description,
         custom_message = EXCLUDED.custom_message,
         updated_at = CURRENT_TIMESTAMP
       WHERE holidays.created_by IS NULL
       RETURNING holiday_id`,
      [dates, names, descs, msgs]
    );

    lastSyncAt = now;
    return { synced: res.rowCount || 0, totalOfficial: toSync.length };
  } catch (err) {
    console.warn('⚠️ [NationalHolidays] Auto-sync notice:', err.message);
    return { synced: 0, error: err.message };
  }
}

/**
 * Fetches all active holidays (auto-integrated official SKB 3 Menteri + Admin manual entries).
 */
export async function getAllHolidays() {
  await ensureOfficialHolidaysSynced();
  const result = await query(
    `SELECT h.holiday_id, TO_CHAR(h.holiday_date, 'YYYY-MM-DD') AS holiday_date,
            h.holiday_name, h.description, h.custom_message, h.created_by,
            h.created_at, h.updated_at, u.full_name AS created_by_name
     FROM holidays h
     LEFT JOIN users u ON h.created_by = u.user_id
     ORDER BY h.holiday_date ASC`
  );
  return result.rows.map(enrichHolidayRow);
}

/**
 * Fetches a single holiday by ISO date ('YYYY-MM-DD') if it exists.
 */
export async function getHolidayByDate(isoDate) {
  await ensureOfficialHolidaysSynced();
  const res = await query(
    `SELECT h.holiday_id, TO_CHAR(h.holiday_date, 'YYYY-MM-DD') AS holiday_date,
            h.holiday_name, h.description, h.custom_message, h.created_by,
            u.full_name AS created_by_name
     FROM holidays h
     LEFT JOIN users u ON h.created_by = u.user_id
     WHERE h.holiday_date = $1::date
     LIMIT 1`,
    [isoDate]
  );
  return res.rows.length > 0 ? enrichHolidayRow(res.rows[0]) : null;
}

/**
 * Fetches all holidays falling inside [startIso, endIso] inclusive.
 */
export async function getHolidaysInRange(startIso, endIso) {
  await ensureOfficialHolidaysSynced();
  const res = await query(
    `SELECT h.holiday_id, TO_CHAR(h.holiday_date, 'YYYY-MM-DD') AS holiday_date,
            h.holiday_name, h.description, h.custom_message, h.created_by,
            u.full_name AS created_by_name
     FROM holidays h
     LEFT JOIN users u ON h.created_by = u.user_id
     WHERE h.holiday_date BETWEEN $1::date AND $2::date
     ORDER BY h.holiday_date ASC`,
    [startIso, endIso]
  );
  return res.rows.map(enrichHolidayRow);
}

export function invalidateHolidaySyncCache() {
  lastSyncAt = 0;
}

export default {
  OFFICIAL_HOLIDAYS,
  ensureOfficialHolidaysSynced,
  getAllHolidays,
  getHolidayByDate,
  getHolidaysInRange,
  enrichHolidayRow,
  markOfficialHolidayDismissed,
  clearDismissedOfficialDate,
  invalidateHolidaySyncCache
};
