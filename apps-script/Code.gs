/**
 * Portal Kependudukan Kepri — Apps Script Backend v2
 *
 * Aman untuk disimpan di repository publik:
 * - Tidak memuat Spreadsheet ID, password, salt, atau token.
 * - Konfigurasi rahasia disimpan di Apps Script Script Properties.
 * - Semua operasi tulis memerlukan token sesi yang divalidasi di server.
 * - Endpoint data publik hanya mengembalikan field agregat yang diizinkan.
 */

const PORTAL_CONFIG = {
  SPREADSHEET_ID_PROPERTY: "PORTAL_SPREADSHEET_ID",
  ADMIN_USERNAME_PROPERTY: "PORTAL_ADMIN_USERNAME",
  ADMIN_SETUP_PASSWORD_PROPERTY: "PORTAL_ADMIN_SETUP_PASSWORD",
  ADMIN_SALT_PROPERTY: "PORTAL_ADMIN_SALT",
  ADMIN_HASH_PROPERTY: "PORTAL_ADMIN_HASH",
  SESSION_PREFIX: "PORTAL_SESSION_",
  SESSION_TTL_SECONDS: 14400,
  LOGIN_FAIL_PREFIX: "PORTAL_LOGIN_FAIL_",
  LOGIN_FAIL_TTL_SECONDS: 300,
  LOGIN_MAX_ATTEMPTS: 5,
  MAX_BULK_ROWS: 250,
  MAX_PUBLIC_ROWS_PER_CATEGORY: 10000
};

const PORTAL_SCHEMA = {
  penduduk: {
    sheet: "Data_Penduduk",
    keys: ["id","tahun","semester","kode","wilayah","laki","perempuan","kk"],
    headers: ["ID","Tahun","Semester","Kode Wilayah","Wilayah","Laki-Laki","Perempuan","Jumlah KK"]
  },
  ktp: {
    sheet: "Data_KTP",
    keys: ["id","tahun","semester","kode","wilayah","jmlKk","jmlPenduduk","wajibKtp","punyaKtp"],
    headers: ["ID","Tahun","Semester","Kode Wilayah","Wilayah","Jumlah KK","Jumlah Penduduk","Wajib KTP","Punya KTP-el"]
  },
  kk: {
    sheet: "Data_KK",
    keys: ["id","tahun","semester","kode","wilayah","jml_kk"],
    headers: ["ID","Tahun","Semester","Kode Wilayah","Wilayah","Jumlah KK"]
  },
  kelahiran: {
    sheet: "Data_Kelahiran",
    keys: ["id","tahun","semester","kode","wilayah","anakLaki","anakPerempuan","memiliki","belum"],
    headers: ["ID","Tahun","Semester","Kode Wilayah","Wilayah","Anak Laki-Laki","Anak Perempuan","Sudah Memiliki","Belum Memiliki"]
  },
  kia: {
    sheet: "Data_KIA",
    keys: ["id","tahun","semester","kode","wilayah","punyaLaki","punyaPrp","blmLaki","blmPrp"],
    headers: ["ID","Tahun","Semester","Kode Wilayah","Wilayah","Sudah Memiliki (L)","Sudah Memiliki (P)","Belum Memiliki (L)","Belum Memiliki (P)"]
  },
  pendidikan: {
    sheet: "Data_Pendidikan",
    keys: ["id","tahun","semester","kode","wilayah","tdkSekolah","blmSD","sd","smp","sma","diploma12","akademiD3","sarjanaD4S1","strata2","strata3","jumlahTotal"],
    headers: ["ID","Tahun","Semester","Kode Wilayah","Wilayah","Tidak/Belum Sekolah","Belum Tamat SD","Tamat SD","SLTP","SLTA","Diploma I/II","Akademi/D3","Diploma IV/S1","Strata II","Strata III","Jumlah Total"]
  },
  usiasekolah: {
    sheet: "Data_UsiaSekolah",
    keys: ["id","tahun","semester","kode","wilayah","sdL","sdP","smpL","smpP","smaL","smaP","ptL","ptP"],
    headers: ["ID","Tahun","Semester","Kode Wilayah","Wilayah","SD (L)","SD (P)","SMP (L)","SMP (P)","SMA (L)","SMA (P)","PT (L)","PT (P)"]
  },
  perkawinan: {
    sheet: "Data_Perkawinan",
    keys: ["id","tahun","semester","kode","wilayah","blmKawinL","blmKawinP","kawinL","kawinP","ceraiHL","ceraiHP","ceraiML","ceraiMP"],
    headers: ["ID","Tahun","Semester","Kode Wilayah","Wilayah","L Belum Kawin","P Belum Kawin","L Kawin","P Kawin","L Cerai Hidup","P Cerai Hidup","L Cerai Mati","P Cerai Mati"]
  },
  umur: {
    sheet: "Data_Umur",
    keys: ["id","tahun","semester","kode","wilayah","u0_4L","u0_4P","u5_9L","u5_9P","u10_14L","u10_14P","u15_19L","u15_19P","u20_24L","u20_24P","u25_29L","u25_29P","u30_34L","u30_34P","u35_39L","u35_39P","u40_44L","u40_44P","u45_49L","u45_49P","u50_54L","u50_54P","u55_59L","u55_59P","u60_64L","u60_64P","u65_69L","u65_69P","u70_74L","u70_74P","u75_plusL","u75_plusP"],
    headers: ["ID","Tahun","Semester","Kode Wilayah","Wilayah","0-4 Thn L","0-4 Thn P","5-9 Thn L","5-9 Thn P","10-14 Thn L","10-14 Thn P","15-19 Thn L","15-19 Thn P","20-24 Thn L","20-24 Thn P","25-29 Thn L","25-29 Thn P","30-34 Thn L","30-34 Thn P","35-39 Thn L","35-39 Thn P","40-44 Thn L","40-44 Thn P","45-49 Thn L","45-49 Thn P","50-54 Thn L","50-54 Thn P","55-59 Thn L","55-59 Thn P","60-64 Thn L","60-64 Thn P","65-69 Thn L","65-69 Thn P","70-74 Thn L","70-74 Thn P","> 75 Thn L","> 75 Thn P"]
  }
};

function doGet(e) {
  const useBridge = e && e.parameter && e.parameter.bridge === "1";
  const output = useBridge
    ? HtmlService.createHtmlOutputFromFile("Bridge")
    : HtmlService.createHtmlOutput("<!doctype html><html lang='id'><meta charset='utf-8'><body style='font:14px Arial,sans-serif;padding:24px;color:#234'>Portal Kependudukan Kepri backend aktif. Endpoint bridge digunakan oleh PWA.</body></html>");
  return output
    .setTitle("Portal Kependudukan Kepri Backend")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function getPortalSpreadsheet_() {
  const id = PropertiesService.getScriptProperties().getProperty(PORTAL_CONFIG.SPREADSHEET_ID_PROPERTY);
  if (!id) throw new Error("Script Property PORTAL_SPREADSHEET_ID belum dikonfigurasi.");
  return SpreadsheetApp.openById(id);
}

/**
 * Jalankan sekali dari Apps Script Editor setelah mengisi PORTAL_SPREADSHEET_ID.
 * Fungsi hanya membuat sheet kategori yang belum ada dan tidak menghapus/mengubah sheet lama.
 */
function setupPortalSheets() {
  const ss = getPortalSpreadsheet_();
  const created = [];
  Object.keys(PORTAL_SCHEMA).forEach(function (category) {
    const schema = PORTAL_SCHEMA[category];
    let sheet = ss.getSheetByName(schema.sheet);
    if (!sheet) {
      sheet = ss.insertSheet(schema.sheet);
      sheet.getRange(1, 1, 1, schema.headers.length).setValues([schema.headers]);
      sheet.getRange(1, 1, 1, schema.headers.length).setFontWeight("bold").setBackground("#dcebea");
      sheet.setFrozenRows(1);
      created.push(schema.sheet);
    }
  });
  return { success: true, created: created, message: created.length ? "Sheet yang belum ada berhasil dibuat." : "Semua sheet kategori sudah tersedia; tidak ada sheet yang diubah." };
}

/**
 * Jalankan sekali dari Apps Script Editor.
 * Script Properties yang diperlukan:
 * - PORTAL_ADMIN_USERNAME
 * - PORTAL_ADMIN_SETUP_PASSWORD (minimal 12 karakter)
 *
 * Fungsi menyimpan salt dan hash, lalu menghapus password sementara.
 */
function initializePortalAdmin() {
  const props = PropertiesService.getScriptProperties();
  const username = String(props.getProperty(PORTAL_CONFIG.ADMIN_USERNAME_PROPERTY) || "").trim();
  const password = String(props.getProperty(PORTAL_CONFIG.ADMIN_SETUP_PASSWORD_PROPERTY) || "");
  if (!username) throw new Error("Isi Script Property PORTAL_ADMIN_USERNAME terlebih dahulu.");
  if (password.length < 12) throw new Error("PORTAL_ADMIN_SETUP_PASSWORD harus minimal 12 karakter.");
  const salt = Utilities.getUuid() + Utilities.getUuid();
  const hash = portalSha256_(salt + "|" + password);
  props.setProperties({
    [PORTAL_CONFIG.ADMIN_SALT_PROPERTY]: salt,
    [PORTAL_CONFIG.ADMIN_HASH_PROPERTY]: hash
  }, false);
  props.deleteProperty(PORTAL_CONFIG.ADMIN_SETUP_PASSWORD_PROPERTY);
  return { success: true, message: "Kredensial administrator disimpan sebagai hash. Hapus atau simpan aman catatan password Anda." };
}

function portalNormalizeHeader_(value) {
  return String(value == null ? "" : value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Audit header sheet sebelum PWA dihubungkan ke spreadsheet operasional.
 * Fungsi ini read-only: tidak mengubah header, nilai, atau baris data.
 */
function verifyPortalSheets() {
  const ss = getPortalSpreadsheet_();
  const results = [];
  Object.keys(PORTAL_SCHEMA).forEach(function (category) {
    const schema = PORTAL_SCHEMA[category];
    const sheet = ss.getSheetByName(schema.sheet);
    if (!sheet) {
      results.push({ category: category, sheet: schema.sheet, status: "MISSING", message: "Sheet belum tersedia." });
      return;
    }
    if (sheet.getLastRow() < 1 || sheet.getLastColumn() < schema.headers.length) {
      results.push({ category: category, sheet: schema.sheet, status: "HEADER_INCOMPLETE", message: "Baris header atau jumlah kolom belum sesuai.", expectedColumns: schema.headers.length, actualColumns: sheet.getLastColumn() });
      return;
    }
    const actual = sheet.getRange(1, 1, 1, schema.headers.length).getDisplayValues()[0];
    const mismatches = [];
    schema.headers.forEach(function (expected, index) {
      if (portalNormalizeHeader_(actual[index]) !== portalNormalizeHeader_(expected)) {
        mismatches.push({ column: index + 1, expected: expected, actual: actual[index] });
      }
    });
    results.push({
      category: category,
      sheet: schema.sheet,
      status: mismatches.length ? "HEADER_MISMATCH" : "OK",
      columns: schema.headers.length,
      mismatches: mismatches
    });
  });
  return {
    success: results.every(function (item) { return item.status === "OK"; }),
    results: results
  };
}

function portalAssertSheetSchema_(sheet, schema) {
  if (!sheet) throw new Error("Sheet " + schema.sheet + " tidak ditemukan.");
  if (sheet.getLastRow() < 1 || sheet.getLastColumn() < schema.headers.length) {
    throw new Error("Header sheet " + schema.sheet + " belum lengkap. Jalankan verifyPortalSheets() sebelum operasi data.");
  }
  const actual = sheet.getRange(1, 1, 1, schema.headers.length).getDisplayValues()[0];
  for (let i = 0; i < schema.headers.length; i++) {
    if (portalNormalizeHeader_(actual[i]) !== portalNormalizeHeader_(schema.headers[i])) {
      throw new Error("Header kolom " + (i + 1) + " pada " + schema.sheet + " tidak sesuai skema. Jalankan verifyPortalSheets(); jangan lakukan impor sebelum diperbaiki.");
    }
  }
}

function portalSha256_(value) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8);
  return bytes.map(function (b) {
    const unsigned = (b + 256) % 256;
    return ("0" + unsigned.toString(16)).slice(-2);
  }).join("");
}

function portalSafeCompare_(left, right) {
  left = String(left || "");
  right = String(right || "");
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}

function portalLogin_(username, password) {
  username = String(username || "").trim();
  password = String(password || "");
  if (!username || !password) throw new Error("Username dan password wajib diisi.");

  const cache = CacheService.getScriptCache();
  const failKey = PORTAL_CONFIG.LOGIN_FAIL_PREFIX + portalSha256_(username.toLowerCase()).slice(0, 24);
  const attempts = Number(cache.get(failKey) || 0);
  if (attempts >= PORTAL_CONFIG.LOGIN_MAX_ATTEMPTS) throw new Error("Terlalu banyak percobaan login. Coba lagi beberapa menit.");

  const props = PropertiesService.getScriptProperties();
  const expectedUser = String(props.getProperty(PORTAL_CONFIG.ADMIN_USERNAME_PROPERTY) || "").trim();
  const salt = props.getProperty(PORTAL_CONFIG.ADMIN_SALT_PROPERTY) || "";
  const expectedHash = props.getProperty(PORTAL_CONFIG.ADMIN_HASH_PROPERTY) || "";
  if (!expectedUser || !salt || !expectedHash) throw new Error("Administrator belum diinisialisasi. Jalankan initializePortalAdmin() di Apps Script Editor.");

  const submittedHash = portalSha256_(salt + "|" + password);
  const valid = portalSafeCompare_(username, expectedUser) && portalSafeCompare_(submittedHash, expectedHash);
  if (!valid) {
    cache.put(failKey, String(attempts + 1), PORTAL_CONFIG.LOGIN_FAIL_TTL_SECONDS);
    return { success: false, message: "Username atau password tidak sesuai." };
  }

  cache.remove(failKey);
  const token = Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
  cache.put(PORTAL_CONFIG.SESSION_PREFIX + token, JSON.stringify({ username: expectedUser, createdAt: Date.now() }), PORTAL_CONFIG.SESSION_TTL_SECONDS);
  return { success: true, token: token, username: expectedUser, expiresIn: PORTAL_CONFIG.SESSION_TTL_SECONDS };
}

function portalRequireAdmin_(token) {
  token = String(token || "");
  if (token.length < 32 || token.length > 128) throw new Error("Sesi administrator tidak valid. Silakan login kembali.");
  const raw = CacheService.getScriptCache().get(PORTAL_CONFIG.SESSION_PREFIX + token);
  if (!raw) throw new Error("Sesi administrator telah berakhir. Silakan login kembali.");
  try {
    const session = JSON.parse(raw);
    if (!session.username) throw new Error("Invalid session");
    return session;
  } catch (e) {
    throw new Error("Sesi administrator tidak valid. Silakan login kembali.");
  }
}

function portalLogout_(token) {
  token = String(token || "");
  if (token) CacheService.getScriptCache().remove(PORTAL_CONFIG.SESSION_PREFIX + token);
  return { success: true };
}

function portalSerializeValue_(value) {
  if (value instanceof Date) return Utilities.formatDate(value, Session.getScriptTimeZone(), "yyyy-MM-dd");
  return value;
}

/**
 * Data ini hanya memuat kolom agregat dari skema yang ditetapkan.
 * Sheet AdminAuth atau kolom tambahan lain tidak pernah dibaca/dikirim ke publik.
 */
function getPortalPublicData(category) {
  const ss = getPortalSpreadsheet_();
  const categories = category ? [String(category)] : Object.keys(PORTAL_SCHEMA);
  const output = {};
  categories.forEach(function (cat) {
    const schema = PORTAL_SCHEMA[cat];
    if (!schema) throw new Error("Kategori data tidak dikenal: " + cat);
    const sheet = ss.getSheetByName(schema.sheet);
    output[cat] = [];
    if (!sheet) return;
    portalAssertSheetSchema_(sheet, schema);
    if (sheet.getLastRow() < 2) return;
    const rowCount = Math.min(sheet.getLastRow() - 1, PORTAL_CONFIG.MAX_PUBLIC_ROWS_PER_CATEGORY);
    const data = sheet.getRange(2, 1, rowCount, schema.keys.length).getValues();
    data.forEach(function (sourceRow) {
      if (sourceRow[0] === "" || sourceRow[0] === null) return;
      const record = {};
      schema.keys.forEach(function (key, index) {
        if (key === "id") return;
        record[key] = portalSerializeValue_(sourceRow[index]);
      });
      output[cat].push(record);
    });
  });
  return { status: "success", data: output, generatedAt: new Date().toISOString() };
}

/** Kompatibilitas pembacaan untuk halaman Apps Script lama; hanya data agregat yang di-whitelist. */
function getAllData() {
  const result = getPortalPublicData();
  return { status: "success", data: result.data };
}

function portalGetAdminData_(token, category) {
  portalRequireAdmin_(token);
  const ss = getPortalSpreadsheet_();
  const categories = category ? [String(category)] : Object.keys(PORTAL_SCHEMA);
  const output = {};
  categories.forEach(function (cat) {
    const schema = PORTAL_SCHEMA[cat];
    if (!schema) throw new Error("Kategori data tidak dikenal: " + cat);
    const sheet = ss.getSheetByName(schema.sheet);
    output[cat] = [];
    if (!sheet) return;
    portalAssertSheetSchema_(sheet, schema);
    if (sheet.getLastRow() < 2) return;
    const rowCount = Math.min(sheet.getLastRow() - 1, PORTAL_CONFIG.MAX_PUBLIC_ROWS_PER_CATEGORY);
    const data = sheet.getRange(2, 1, rowCount, schema.keys.length).getValues();
    data.forEach(function (sourceRow) {
      if (sourceRow[0] === "" || sourceRow[0] === null) return;
      const record = {};
      schema.keys.forEach(function (key, index) {
        record[key] = portalSerializeValue_(sourceRow[index]);
      });
      output[cat].push(record);
    });
  });
  return { status: "success", data: output, generatedAt: new Date().toISOString() };
}

function portalNormalizeRecord_(category, source) {
  const schema = PORTAL_SCHEMA[category];
  if (!schema) throw new Error("Kategori data tidak dikenal.");
  if (!source || typeof source !== "object" || Array.isArray(source)) throw new Error("Format record tidak valid.");

  const record = {};
  schema.keys.forEach(function (key) {
    if (key === "id") {
      record.id = source.id == null ? "" : String(source.id).trim();
      return;
    }
    const raw = source[key];
    if (key === "tahun") {
      const year = Number(raw);
      if (!Number.isInteger(year) || year < 1900 || year > 2100) throw new Error("Tahun data tidak valid.");
      record[key] = year;
    } else if (key === "semester") {
      const semester = Number(raw);
      if (semester !== 1 && semester !== 2) throw new Error("Semester harus 1 atau 2.");
      record[key] = semester;
    } else if (key === "kode") {
      const code = String(raw == null ? "" : raw).trim();
      if (!/^[0-9]{4,13}$/.test(code)) throw new Error("Kode wilayah harus berupa 4–13 digit.");
      record[key] = code;
    } else if (key === "wilayah") {
      const name = String(raw == null ? "" : raw).trim();
      if (!name || name.length > 150) throw new Error("Nama wilayah wajib diisi dan maksimal 150 karakter.");
      record[key] = name.replace(/^[=+\-@]/, "'");
    } else {
      if (raw === "" || raw === null || raw === undefined) {
        record[key] = "";
      } else {
        const numeric = Number(raw);
        if (!Number.isFinite(numeric) || numeric < 0 || !Number.isInteger(numeric)) {
          throw new Error("Nilai " + key + " harus bilangan bulat non-negatif.");
        }
        record[key] = numeric;
      }
    }
  });
  return record;
}

function portalNextId_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 1;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  let maxId = 0;
  ids.forEach(function (row) {
    const numeric = Number(row[0]);
    if (Number.isFinite(numeric) && numeric > maxId) maxId = numeric;
  });
  return maxId + 1;
}

function portalSaveRecord_(token, category, source) {
  portalRequireAdmin_(token);
  const schema = PORTAL_SCHEMA[category];
  if (!schema) throw new Error("Kategori data tidak dikenal.");
  const record = portalNormalizeRecord_(category, source);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = getPortalSpreadsheet_().getSheetByName(schema.sheet);
    if (!sheet) throw new Error("Sheet " + schema.sheet + " belum tersedia. Jalankan setupPortalSheets().");
    portalAssertSheetSchema_(sheet, schema);
    const values = schema.keys.map(function (key) { return record[key] === undefined ? "" : record[key]; });
    if (record.id) {
      const lastRow = sheet.getLastRow();
      if (lastRow < 2) throw new Error("Data dengan ID tersebut tidak ditemukan.");
      const ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === record.id) { targetRow = i + 2; break; }
      }
      if (targetRow < 0) throw new Error("Data dengan ID " + record.id + " tidak ditemukan.");
      sheet.getRange(targetRow, 1, 1, schema.keys.length).setValues([values]);
      return { success: true, id: record.id, updated: true };
    }
    const id = portalNextId_(sheet);
    values[0] = id;
    sheet.getRange(sheet.getLastRow() + 1, 1, 1, schema.keys.length).setValues([values]);
    return { success: true, id: String(id), created: true };
  } finally {
    lock.releaseLock();
  }
}

function portalDeleteRecord_(token, category, id) {
  portalRequireAdmin_(token);
  const schema = PORTAL_SCHEMA[category];
  if (!schema) throw new Error("Kategori data tidak dikenal.");
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = getPortalSpreadsheet_().getSheetByName(schema.sheet);
    if (!sheet || sheet.getLastRow() < 2) return { success: false, message: "Data tidak ditemukan." };
    portalAssertSheetSchema_(sheet, schema);
    const ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getDisplayValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(id)) {
        sheet.deleteRow(i + 2);
        return { success: true };
      }
    }
    return { success: false, message: "ID data tidak ditemukan." };
  } finally {
    lock.releaseLock();
  }
}

function portalBulkImport_(token, category, rows) {
  portalRequireAdmin_(token);
  const schema = PORTAL_SCHEMA[category];
  if (!schema) throw new Error("Kategori data tidak dikenal.");
  if (!Array.isArray(rows) || rows.length < 1) throw new Error("Data impor kosong.");
  if (rows.length > PORTAL_CONFIG.MAX_BULK_ROWS) throw new Error("Maksimal " + PORTAL_CONFIG.MAX_BULK_ROWS + " baris per batch.");

  const normalized = rows.map(function (row) { return portalNormalizeRecord_(category, row); });
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = getPortalSpreadsheet_().getSheetByName(schema.sheet);
    if (!sheet) throw new Error("Sheet " + schema.sheet + " belum tersedia. Jalankan setupPortalSheets().");
    portalAssertSheetSchema_(sheet, schema);
    let nextId = portalNextId_(sheet);
    const values = normalized.map(function (record) {
      const row = schema.keys.map(function (key) {
        if (key === "id") return nextId;
        return record[key] === undefined ? "" : record[key];
      });
      nextId++;
      return row;
    });
    sheet.getRange(sheet.getLastRow() + 1, 1, values.length, schema.keys.length).setValues(values);
    return { success: true, count: values.length };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Satu pintu dispatch untuk iframe Bridge. Aksi admin semuanya memerlukan sessionToken.
 */
function dispatchPortalRequest(action, payload) {
  payload = payload || {};
  if (typeof action !== "string" || action.length > 40) throw new Error("Aksi tidak valid.");

  switch (action) {
    case "ping":
      return { success: true, service: "Portal Kependudukan Bridge", version: "2.0.0" };
    case "publicData":
      return getPortalPublicData(payload.category || "");
    case "adminData":
      return portalGetAdminData_(payload.sessionToken, payload.category || "");
    case "login":
      return portalLogin_(payload.username, payload.password);
    case "logout":
      return portalLogout_(payload.sessionToken);
    case "save":
      return portalSaveRecord_(payload.sessionToken, payload.category, payload.record);
    case "delete":
      return portalDeleteRecord_(payload.sessionToken, payload.category, payload.id);
    case "bulkImport":
      return portalBulkImport_(payload.sessionToken, payload.category, payload.rows);
    default:
      throw new Error("Aksi tidak diizinkan.");
  }
}
