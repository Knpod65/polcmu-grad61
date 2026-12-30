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
    return [p.otp, p.email.toLowerCase(), m, p.claimed ? 1 : 0, p.vouched ? 1 : 0, p.sid, p.name];
  });
  return { majors: majors, rows: rows };
}
function saveRoster_(all) { cachePut_('roster', { at: Date.now(), v: pack_(all) }, 600); }

/** หาคนจากรายชื่อย่อที่จำไว้ key เป็น OTP อีเมลตัวเล็ก หรือรหัสนักศึกษา ไม่พบ = null ให้ไปหาในชีตต่อ */
function quick_(key) {
  const r = fresh_('roster', 45, function () { return pack_(people_()); });
  const x = r.rows.filter(function (row) { return row[0] === key || row[1] === key || (row[5] && row[5] === key); })[0];
  if (!x) return null;
  const mark = cacheGet_('mark_' + x[0]); // เจ้าหน้าที่เพิ่งกดในช่วงที่รายชื่อย่อยังไม่ทันอัปเดต
  return { otp: x[0], major: r.majors[x[2]], name: x[6] || '', claimed: !!x[3] || mark === 'claim', vouched: !!x[4] || mark === 'vouch' };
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
    (p.major ? '&' + EVALUATE_MAJOR_ENTRY + '=' + encodeURIComponent(choice_('evaluate', p.major)) : '') +
    (p.name && EVALUATE_NAME_ENTRY ? '&' + EVALUATE_NAME_ENTRY + '=' + encodeURIComponent(p.name) : '');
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

/* ---------- ตรวจรายชื่อบัณฑิตด้วยรหัสนักศึกษา ---------- */

/** รหัสนักศึกษา -> [ชื่อ-สกุล, สาขา, ระดับ] อ่านเฉพาะ 4 คอลัมน์นี้ ไม่แตะเบอร์โทรและอีเมล */
function grads_(age) {
  return fresh_('grads', age, function () {
    const sheet = SpreadsheetApp.openById(GRADS_SHEET).getSheetByName('รายชื่อ');
    if (!sheet) throw new Error('ไม่พบแท็บ "รายชื่อ" ในชีตรายชื่อผู้รับปริญญา');
    const rows = sheet.getDataRange().getDisplayValues(), head = rows[0].map(function (h) { return h.trim(); });
    const col = ['รหัสนักศึกษา', 'ชื่อ-สกุล', 'สาขาวิชา', 'ระดับ'].map(function (h) {
      const i = head.indexOf(h);
      if (i < 0) throw new Error('ชีตรายชื่อผู้รับปริญญาไม่มีคอลัมน์ "' + h + '"');
      return i;
    });
    const out = {};
    rows.slice(1).forEach(function (r) {
      const id = digits_(r[col[0]]);
      if (id.length === 9) out[id] = col.slice(1).map(function (i) { return r[i].replace(/\s+/g, ' ').trim(); });
    });
    return out;
  });
}

/** หาตัวเลือกสาขาในฟอร์มที่ตรงกัน แม้ฟอร์มจะพิมพ์ "เเ" แทน "แ" เพราะฟอร์มต้องได้ข้อความที่ตรงทุกตัวจึงจะเลือกให้ */
function choice_(form, major, level) {
  const plain = function (t) { return t.replace(/เเ/g, 'แ').replace(/\s+/g, ''); };
  let options;
  try {
    options = fresh_('choices', 300, function () {
      const read = function (id) {
        const item = FormApp.openById(id).getItems().filter(function (i) { return i.getTitle().trim() === CONFIG.majorField; })[0];
        if (!item) return [];
        const list = item.getType() === FormApp.ItemType.LIST ? item.asListItem() : item.asMultipleChoiceItem();
        return list.getChoices().map(function (c) { return c.getValue(); });
      };
      return { register: read(CONFIG.registerFormId), evaluate: read(CONFIG.evaluateFormId) };
    })[form];
  } catch (e) { return major; }
  const want = [major + '(ระดับ' + level + ')', major].map(plain);
  return options.filter(function (o) { return plain(o) === want[0]; })[0] || options.filter(function (o) { return plain(o) === want[1]; })[0] || major;
}

/** หน้าลงทะเบียนเรียกใช้ได้โดยไม่มี PIN จึงตอบเฉพาะชื่อและสาขา */
function lookupStudent(id, email) {
  const sid = digits_(id), low = String(email || '').trim().toLowerCase().slice(0, 200);
  if (sid.length !== 9) return { found: false };
  const g = grads_(300)[sid] || grads_(10)[sid]; // ไม่พบ = อาจเพิ่งเพิ่มชื่อในชีต
  if (!g) return { found: false };
  const rows = fresh_('roster', 45, function () { return pack_(people_()); }).rows;
  const bySid = rows.filter(function (r) { return r[5] === sid; })[0], byMail = rows.filter(function (r) { return r[1] === low; })[0];
  const dup = bySid ? (bySid[1] === low ? 'same' : 'other') : byMail ? (byMail[5] ? 'email' : 'same') : '';
  return { found: true, name: g[0], major: choice_('register', g[1], g[2]), dup: dup,
           hint: dup === 'other' ? bySid[1].replace(/^(.).*(@.*)$/, '$1***$2') : '' };
}

/* ---------- กันลงทะเบียนซ้ำ: 1 รหัสนักศึกษา = 1 OTP และ 1 อีเมล = 1 คน ---------- */

let lastDupes = null;

/** แยกคำตอบฟอร์มเป็นคนใหม่ (add) กับรายการซ้ำ ไม่แตะคนที่ได้ OTP แล้ว
 *  alias   อีเมลใหม่ของรหัสที่มี OTP แล้ว ใช้ OTP ใบแรก
 *  blocked รหัสที่ยังไม่ได้ OTP เพราะใช้อีเมลของคนอื่น  shared อีเมลที่มีมากกว่า 1 คน ต้องถามรหัสแทน
 *  list    รายการที่เจ้าหน้าที่ต้องติดตาม */
function sortAnswers_(answers, people) {
  const mail = {}, sid = {}, late = [], seen = {}, out = { add: [], alias: {}, blocked: {}, shared: [], list: [] };
  const plain = function (n) { return String(n || '').replace(/\s+/g, '').replace(/^(นางสาว|นาย|นาง)/, ''); };
  const own = function (email, id, name) { mail[email] = id || '-'; if (id) sid[id] = { email: email, name: plain(name) }; };
  people.forEach(function (p) { own(p.email.toLowerCase(), p.sid, p.name); });
  answers.forEach(function (r) {
    const email = r.email.toLowerCase(), id = r.sid && r.sid.length === 9 ? r.sid : '';
    if (id && sid[id]) { if (sid[id].email !== email) late.push([r, email, id]); }
    else if (!mail[email]) { out.add.push(r); own(email, id, r.name); }
    else if (id && mail[email] !== '-') late.push([r, email, id]);
  });
  late.forEach(function (x) { // ตรวจหลังอ่านครบ เพราะคนที่ติดอาจลงใหม่ด้วยอีเมลตัวเองแล้ว
    const r = x[0], email = x[1], id = x[2], key = email + '|' + id;
    if (seen[key]) return;
    seen[key] = true;
    if (!sid[id]) {
      out.blocked[id] = 1;
      if (out.shared.indexOf(email) < 0) out.shared.push(email);
      out.list.push({ why: 'email', name: r.name, sid: id, email: email });
      return;
    }
    if (sid[id].email === email) return;
    if (!mail[email]) out.alias[email] = id;
    if (r.sid === id && sid[id].name !== plain(r.name)) out.list.push({ why: 'sid', name: r.name, sid: id, email: email });
  });
  // คนที่เคยติดแล้วลงใหม่สำเร็จ ไม่ต้องติดตามอีก
  const mine = {};
  answers.forEach(function (r) { if (sid[r.sid] && sid[r.sid].email === r.email.toLowerCase()) mine[r.sid + '|' + plain(r.name)] = true; });
  out.list = out.list.filter(function (x) { return x.why === 'email' || !mine[x.sid + '|' + plain(x.name)]; });
  return out;
}

function keepDupes_(s) {
  lastDupes = { alias: s.alias, blocked: s.blocked, shared: s.shared, list: s.list.slice(0, 50) };
  cachePut_('dupes', { at: Date.now(), v: lastDupes }, 600);
  return lastDupes;
}

function dupes_() {
  try { return fresh_('dupes', 60, function () { const s = sortAnswers_(registrations_(), people_()); return { alias: s.alias, blocked: s.blocked, shared: s.shared, list: s.list.slice(0, 50) }; }); }
  catch (e) { return { alias: {}, blocked: {}, shared: [], list: [] }; }
}

/** หาคนจาก OTP อีเมลตัวเล็ก หรือรหัสนักศึกษา คืน { person } หรือ { shared } หรือ { blocked } หรือ {} */
function find_(key) {
  const mail = key.indexOf('@') > 0;
  if (mail && dupes_().shared.indexOf(key) >= 0) return { shared: true };
  const hit = quick_(key);
  if (hit) return { person: hit };
  const match = function (all, k) { return all.filter(function (p) { return p.otp === k || (p.sid && p.sid === k) || p.email.toLowerCase() === k; })[0]; };
  if (!mail && key.length !== 9) { const p = match(people_(), key); return p ? { person: p } : {}; }
  const all = addPeople_(), d = lastDupes || dupes_(); // อาจเพิ่งลงทะเบียน
  if (mail && d.shared.indexOf(key) >= 0) return { shared: true };
  const person = match(all, key) || (d.alias[key] && match(all, d.alias[key]));
  return person ? { person: person } : d.blocked[key] ? { blocked: true } : {};
}
