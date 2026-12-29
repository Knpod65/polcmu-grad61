/* ---------- หน่วยความจำชั่วคราว: ลดการเปิดชีต ให้คนจำนวนมากไม่ต้องรอนาน ----------
   หน้าผู้ร่วมงานอ่านจากที่นี่ก่อน ส่วนการเช็กอินและจ่ายของตรวจกับชีตจริงเสมอ */
let cacheOnly = false;

function cacheGet_(key) {
  try { return JSON.parse(CacheService.getScriptCache().get(key) || 'null'); } catch (e) { return null; }
}
function cachePut_(key, value, seconds) {
  const cache = CacheService.getScriptCache();
  try { cache.put(key, JSON.stringify(value), seconds); }
  catch (e) { try { cache.remove(key); } catch (e2) { /* จำไม่ได้ก็อ่านชีตตามปกติ */ } }
}

/** ใช้ค่าที่จำไว้ถ้าอายุไม่เกิน age วินาที ถ้าเก่ากว่านั้นให้คนเดียวไปอ่านใหม่ คนอื่นใช้ค่าเดิมไปก่อน ถ้าอ่านไม่ได้ก็ใช้ค่าเดิม */
function fresh_(key, age, load) {
  const hit = cacheGet_(key), now = Date.now();
  if (hit && (cacheOnly || now - hit.at < age * 1000)) return hit.v;
  if (cacheOnly) throw new Error('NO_CACHE');
  if (hit) {
    if (cacheGet_(key + '_busy')) return hit.v;
    cachePut_(key + '_busy', 1, 10);
  }
  try {
    const v = load();
    cachePut_(key, { at: now, v: v }, 600);
    return v;
  } catch (e) {
    if (hit) return hit.v;
    throw e;
  } finally { if (hit) try { CacheService.getScriptCache().remove(key + '_busy'); } catch (e) { /* หมดอายุเอง */ } }
}

/** ค่าในชีตตั้งค่าสำหรับหน้าเว็บ แก้ในชีตแล้วมีผลภายในราว 1 นาที */
function cfg_() { return fresh_('cfg', 30, settings_); }

function pack_(all) {
  const majors = [];
  const rows = all.map(function (p) {
    let m = majors.indexOf(p.major);
    if (m < 0) m = majors.push(p.major) - 1;
    return [p.otp, p.email.toLowerCase(), m, p.claimed ? 1 : 0, p.vouched ? 1 : 0];
  });
  return { majors: majors, rows: rows };
}
function saveRoster_(all) { cachePut_('roster', { at: Date.now(), v: pack_(all) }, 600); }

/** หาคนจากรายชื่อย่อที่จำไว้ key เป็น OTP หรืออีเมลตัวเล็ก ไม่พบ = null ให้ไปหาในชีตต่อ */
function quick_(key) {
  const r = fresh_('roster', 45, function () { return pack_(people_()); });
  const x = r.rows.filter(function (row) { return row[0] === key || row[1] === key; })[0];
  if (!x) return null;
  const mark = cacheGet_('mark_' + x[0]); // เจ้าหน้าที่เพิ่งกดในช่วงที่รายชื่อย่อยังไม่ทันอัปเดต
  return { otp: x[0], major: r.majors[x[2]], claimed: !!x[3] || mark === 'claim', vouched: !!x[4] || mark === 'vouch' };
}

/** OTP ที่ทำแบบประเมินแล้ว ถ้าคนใน need ยังไม่อยู่ในรายการ จะอ่านคำตอบล่าสุดก่อนตอบว่าไม่พบ */
function done_(need) {
  const load = function () { return Object.keys(evaluated_()); };
  let list = fresh_('eval', 20, load);
  if (need.some(function (o) { return list.indexOf(o) < 0; })) list = fresh_('eval', 3, load);
  const out = {};
  list.forEach(function (o) { out[o] = true; });
  return out;
}

/** ช่อง OTP ในแบบประเมินถูกลบหรือเปลี่ยนชื่อ = QR รับของจะไม่ขึ้นเลย เจ้าหน้าที่ต้องรู้ทันที */
function otpFieldMissing_() {
  const load = function () {
    const inForm = FormApp.openById(CONFIG.evaluateFormId).getItems().some(function (i) { return i.getTitle().trim() === CONFIG.otpField; });
    return !inForm || !formRows_('EVALUATE_SHEET', [exact_(CONFIG.otpField)]);
  };
  try { return fresh_('otpfield', 300, load) && fresh_('otpfield', 30, load); } // พบว่าหาย ตรวจถี่ขึ้น แก้แล้วแถบเตือนจะหายเอง
  catch (e) { console.warn('ตรวจช่อง OTP ไม่ได้: ' + e.message); return false; }
}

/** ข้อความของ Google ตอนคนเข้าพร้อมกันเกินกำหนด มีทั้งไทยและอังกฤษ */
function isBusy_(message) { return /BUSY|พร้อมกัน|มากเกินไป|simultaneous|too many/i.test(message); }

function status_(p, need) {
  const evaluated = p.vouched || !!done_(need)[p.otp];
  const formUrl = (PropertiesService.getScriptProperties().getProperty('EVALUATE_URL') || '').replace('=000000', '=' + p.otp) +
    (p.major ? '&' + EVALUATE_MAJOR_ENTRY + '=' + encodeURIComponent(p.major) : '');
  return { found: true, otp: p.otp, evaluated: evaluated, claimed: p.claimed, formUrl: formUrl,
           qr: evaluated && !p.claimed ? qrBase64_(webAppUrl_(cfg_()) + '?otp=' + p.otp) : '' };
}

/** สถานะแรกที่ส่งไปพร้อมหน้าเว็บ ใช้เฉพาะค่าที่จำไว้ ไม่เปิดชีต ถ้าไม่มีให้หน้าเว็บถามเอง */
function firstStatus_(code) {
  if (code.length !== 6) return null;
  cacheOnly = true;
  try { const p = quick_(code); return p ? status_(p, []) : null; }
  catch (e) { return null; }
  finally { cacheOnly = false; }
}
