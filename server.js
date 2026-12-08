// UFM Canteen – server không cần cài thư viện ngoài (chỉ Node >= 18)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

process.env.TZ = 'Asia/Ho_Chi_Minh'; // máy chủ cloud thường chạy giờ UTC -> ép về giờ Việt Nam
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUB = path.join(__dirname, 'public');

// ---------- tiện ích ----------
const pad = (n, l = 2) => String(n).padStart(l, '0');
const dstr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toMin = (s) => { const [h, m] = s.split(':'); return +h * 60 + +m; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const bad = (msg, code = 400) => { throw new HttpError(code, msg); };

// ---------- dữ liệu ----------
let db;
// Có DATABASE_URL (Postgres, vd Neon) -> lưu vào Postgres; không có -> lưu file JSON trong DATA_DIR
let pool = null;
if (process.env.DATABASE_URL) {
  const { Pool } = require('pg');
  pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 30000 });
  pool.on('error', (e) => console.error('pg pool:', e.message));
}
let writeChain = Promise.resolve();
function save() {
  if (!pool) {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, DB_FILE);
    return;
  }
  const json = JSON.stringify(db); // chụp trạng thái ngay lúc gọi, ghi lần lượt theo thứ tự
  writeChain = writeChain
    .then(() => pool.query('insert into app_state(id, data) values (1, $1::jsonb) on conflict (id) do update set data = excluded.data', [json]))
    .catch((e) => console.error('LƯU DỮ LIỆU THẤT BẠI:', e.message));
}
async function shutdown() { try { await writeChain; } finally { process.exit(0); } }
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
// Thực đơn thật của căn tin (giá size M với đồ uống có size). Tên, giá, giới hạn/ngày sửa được trong trang căn tin.
function realMenu() {
  const G = [
    ['Điểm tâm sáng', '🍜', 30, ['Bún bò Huế', 'Hủ tiếu giò heo', 'Bún thịt nướng', 'Cơm tấm sườn / ba chỉ', 'Bún riêu', 'Bánh ướt', 'Phở bò tái / nạm / gân', 'Bánh canh giò heo']],
    ['Điểm tâm sáng', '🍚', 35, ['Cơm tấm sườn non', 'Hủ tiếu hải sản / khô', 'Bún Thái', 'Hủ tiếu hoành thánh / khô', 'Bò né']],
    ['Điểm tâm sáng', '🥪', 20, ['Xôi mặn', 'Bánh mì thập cẩm']],
    ['Cơm trưa', '🍛', 30, ['Cơm sườn', 'Cơm bì rọi', 'Cơm gà', 'Cơm gà kho sả', 'Cơm cánh gà chiên nước mắm', 'Cơm thịt kho tàu', 'Cơm cá lóc kho tiêu']],
    ['Cơm trưa', '🍲', 35, ['Cơm canh chua cá lóc', 'Cơm thịt lược + cá phảo']],
    ['Cơm chiều', '🍗', 30, ['Cơm tấm', 'Cơm gà xối mỡ', 'Mỳ xào hải sản', 'Mỳ xào bò', 'Mỳ Ý sốt bò bằm', 'Mỳ Ý hải sản']],
    ['Cơm chiều', '🍖', 35, ['Cơm gà chiên sốt Hàn Quốc']],
    ['Món thêm', '🥚', 5, ['Trứng / bì / chả thêm', 'Chả giò', 'Đậu hũ']],
    ['Món thêm', '🍢', 10, ['Nem nướng']],
    ['Cà phê', '☕', 20, ['Cà phê sữa', 'Bạc xỉu', 'Sữa tươi cà phê']],
    ['Cà phê', '☕', 17, ['Cà phê đen']],
    ['Cà phê', '☕', 25, ['Cà phê muối']],
    ['Trà trái cây', '🍹', 15, ['Hồng trà sốt tắc xí muội']],
    ['Trà trái cây', '🍹', 20, ['Trà chanh việt quất', 'Trà ổi hồng']],
    ['Trà trái cây', '🍹', 25, ['Trà xoài chanh dây', 'Trà măng cầu', 'Trà dâu tây']],
    ['Trà sữa', '🧋', 20, ['Trà sữa truyền thống']],
    ['Trà sữa', '🧋', 25, ['Trà sữa socola', 'Hồng trà milk foam', 'Olong Machiato', 'Matcha latte', 'Cacao latte']],
    ['Soda', '🥤', 30, ['Soda việt quất', 'Soda dâu tây', 'Soda đào', 'Soda xoài']],
    ['Sữa chua', '🍨', 25, ['Sữa chua xoài chanh dây', 'Sữa chua việt quất', 'Sữa chua dâu tây']],
    ['Sữa chua', '🍨', 20, ['Sữa chua đá']],
    ['Sinh tố', '🥭', 25, ['Sinh tố mãng cầu', 'Sinh tố bơ', 'Sinh tố dâu tây', 'Sinh tố sapoche']],
    ['Sinh tố', '🥭', 20, ['Sinh tố xoài']],
    ['Nước ép', '🍊', 17, ['Nước ép cam']],
    ['Nước ép', '🍊', 20, ['Nước ép thơm', 'Nước ép cà rốt', 'Nước ép ổi', 'Nước ép dưa hấu', 'Nước ép táo đỏ', 'Nước ép sơ ri']],
    ['Nước ép', '🍈', 25, ['Nước ép dưa lưới']],
    ['Nước ép', '🥬', 15, ['Rau má sữa']],
  ];
  const out = [];
  for (const [cat, emoji, k, names] of G) for (const n of names) {
    const drink = !['Điểm tâm sáng', 'Cơm trưa', 'Cơm chiều', 'Món thêm'].includes(cat);
    out.push({ id: 'm' + (out.length + 1), name: n, category: cat, price: k * 1000, quota: drink ? null : cat === 'Món thêm' ? 30 : 25, emoji, active: true });
  }
  return out;
}
function seed() {
  const slots = [];
  for (let m = 7 * 60; m < 17 * 60; m += 30) slots.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
  db = {
    settings: { slots, slotCapacity: 15, cutoffMin: 10, slotLen: 30, bank: null },
    menu: realMenu(),
    orders: [],
    seq: {},
    users: [],
    sessions: {},
    setupCode: process.env.CANTEEN_SETUP_CODE || crypto.randomBytes(4).toString('hex'),
  };
  // Dữ liệu mẫu 7 ngày trước để trang thống kê / dự báo có số liệu ngay (xoá bằng: npm run reset-empty)
  if (process.env.SEED_DEMO === '1') {
    let r = 12345; const rnd = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let back = 7; back >= 1; back--) {
      const date = dstr(addDays(new Date(), -back));
      const n = 25 + Math.floor(rnd() * 20);
      for (let k = 1; k <= n; k++) {
        const items = [];
        const main = db.menu[Math.floor(rnd() * 13)];
        items.push({ id: main.id, name: main.name, price: main.price, qty: 1 + (rnd() < 0.15 ? 1 : 0) });
        if (rnd() < 0.7) { const d = db.menu[db.menu.length - 1 - Math.floor(rnd() * 20)]; items.push({ id: d.id, name: d.name, price: d.price, qty: 1 }); }
        db.orders.push({
          id: crypto.randomUUID(), code: pad(k, 3), date, slot: db.settings.slots[Math.floor(rnd() * db.settings.slots.length)],
          name: 'SV mẫu', mssv: '2100' + pad(Math.floor(rnd() * 9000), 4), items, note: '',
          total: items.reduce((s, i) => s + i.price * i.qty, 0), pay: rnd() < 0.5 ? 'online' : 'cash', paid: true,
          status: 'done', createdAt: date + 'T07:00:00',
        });
      }
    }
  }
  save();
}
async function load() {
  if (pool) {
    await pool.query('create table if not exists app_state (id int primary key, data jsonb not null)');
    await pool.query('create table if not exists images (id text primary key, data bytea not null)');
    const r = await pool.query('select data from app_state where id = 1');
    if (r.rows[0]) db = r.rows[0].data; else seed();
  } else {
    try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { seed(); }
  }
  db.users ||= []; db.sessions ||= {}; db.settings.bank ||= null;
  if (process.env.CANTEEN_SETUP_CODE) db.setupCode = process.env.CANTEEN_SETUP_CODE;
  if (!db.setupCode) db.setupCode = crypto.randomBytes(4).toString('hex');
  save();
}

// ---------- ảnh món (lưu riêng, không nhét vào khối JSON chính) ----------
const IMG_DIR = path.join(DATA_DIR, 'img');
const imgStore = {
  async put(id, buf) {
    if (pool) await pool.query('insert into images(id, data) values ($1, $2) on conflict (id) do update set data = excluded.data', [id, buf]);
    else { fs.mkdirSync(IMG_DIR, { recursive: true }); fs.writeFileSync(path.join(IMG_DIR, id + '.jpg'), buf); }
  },
  async get(id) {
    if (pool) { const r = await pool.query('select data from images where id = $1', [id]); return r.rows[0]?.data || null; }
    try { return fs.readFileSync(path.join(IMG_DIR, id + '.jpg')); } catch { return null; }
  },
};
const BANKS = { '970436': 'Vietcombank', '970407': 'Techcombank', '970422': 'MB Bank', '970416': 'ACB', '970418': 'BIDV',
  '970415': 'VietinBank', '970423': 'TPBank', '970432': 'VPBank', '970403': 'Sacombank', '970405': 'Agribank', '970443': 'SHB',
  '970448': 'OCB', '970426': 'MSB', '970441': 'VIB', '970437': 'HDBank', '970431': 'Eximbank', '970440': 'SeABank', '970449': 'LPBank' };

const live = (o) => o.status !== 'cancelled';
const todayOrders = () => db.orders.filter((o) => o.date === dstr() && live(o));
const usedQty = (id) => todayOrders().reduce((s, o) => s + (o.items.find((i) => i.id === id)?.qty || 0), 0);
const remaining = (it) => (it.quota == null ? null : Math.max(0, it.quota - usedQty(it.id)));

// ---------- nghiệp vụ ----------
// Ảnh minh hoạ mặc định (public/food, nguồn Wikimedia Commons – xem public/food/CREDITS.md); ảnh căn tin tự tải lên sẽ thay thế
const FOOD_RULES = [[/bun bo/, 'bun-bo-hue'], [/hu tieu/, 'hu-tieu'], [/bun thit nuong/, 'bun-thit-nuong'], [/bun rieu/, 'bun-rieu'],
  [/bun thai/, 'bun-thai'], [/banh uot/, 'banh-uot'], [/banh canh/, 'banh-canh'], [/banh mi/, 'banh-mi'], [/^pho/, 'pho-bo'], [/^xoi/, 'xoi'],
  [/nem nuong/, 'nem-nuong'], [/canh chua/, 'canh-chua'], [/thit kho|ca kho/, 'thit-kho'], [/com ga/, 'com-ga'], [/^m[yi] /, 'mi-xao'],
  [/^com/, 'com-tam'], [/ca phe|bac xiu/, 'ca-phe'], [/tra sua|milk foam|olong|matcha|cacao/, 'tra-sua'], [/^tra /, 'tra-trai-cay'],
  [/soda/, 'soda'], [/sinh to/, 'sinh-to'], [/nuoc ep|rau ma/, 'nuoc-ep']];
const plain = (t) => String(t).toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function foodPhoto(m) {
  const n = plain(m.name); const r = FOOD_RULES.find(([re]) => re.test(n)); if (!r) return null;
  return fs.existsSync(path.join(PUB, 'food', r[1] + '.jpg')) ? `/food/${r[1]}.jpg` : null;
}
const imgUrl = (m) => (m.imgVer ? `/img/${m.id}?v=${m.imgVer}` : foodPhoto(m));
function menuView() {
  const now = new Date(); const nowMin = now.getHours() * 60 + now.getMinutes();
  const s = db.settings; const orders = todayOrders();
  return {
    date: dstr(),
    payOnline: !!db.settings.bank,
    menu: db.menu.filter((m) => m.active).map((m) => ({ ...m, img: imgUrl(m), remaining: remaining(m) })),
    slots: s.slots.map((t) => {
      const used = orders.filter((o) => o.slot === t).length;
      const end = toMin(t) + s.slotLen;
      return { time: t, label: `${t} - ${pad(Math.floor(end / 60))}:${pad(end % 60)}`, left: Math.max(0, s.slotCapacity - used),
        open: toMin(t) - s.cutoffMin > nowMin };
    }),
  };
}

function cleanStr(v, max) { return String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max); }

function createOrder(b, user) {
  const name = user.name; const mssv = user.login;
  if (!['online', 'cash'].includes(b.pay)) bad('Chọn hình thức thanh toán');
  if (b.pay === 'online' && !db.settings.bank) bad('Căn tin chưa thiết lập chuyển khoản, hãy chọn trả tại quầy');
  if (!Array.isArray(b.items) || !b.items.length) bad('Giỏ hàng trống');
  const v = menuView();
  const slot = v.slots.find((s) => s.time === b.slot);
  if (!slot) bad('Khung giờ không hợp lệ');
  if (!slot.open) bad('Khung giờ này đã đóng, hãy chọn khung giờ sau');
  if (slot.left <= 0) bad('Khung giờ này đã đầy');
  const merged = new Map();
  for (const x of b.items) {
    const qty = Number(x.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 10) bad('Số lượng mỗi món từ 1 đến 10');
    merged.set(x.id, (merged.get(x.id) || 0) + qty);
  }
  const items = [];
  for (const [id, qty] of merged) {
    const m = v.menu.find((i) => i.id === id);
    if (!m) bad('Có món không còn bán');
    if (m.remaining != null && qty > m.remaining) bad(`"${m.name}" chỉ còn ${m.remaining} phần`);
    if (qty > 10) bad('Số lượng mỗi món tối đa 10');
    items.push({ id, name: m.name, price: m.price, qty });
  }
  const date = dstr();
  db.seq[date] = (db.seq[date] || 0) + 1;
  const order = {
    id: crypto.randomUUID(), uid: user.id, code: pad(db.seq[date], 3), date, slot: b.slot, name, mssv, items,
    note: cleanStr(b.note, 120), total: items.reduce((s, i) => s + i.price * i.qty, 0),
    pay: b.pay, paid: false, status: 'new', createdAt: new Date().toISOString(),
  };
  db.orders.push(order); save();
  return order;
}

const FLOW = { new: 'preparing', preparing: 'ready', ready: 'done' };
function findOrder(id) { return db.orders.find((o) => o.id === id) || bad('Không tìm thấy đơn', 404); }

function report(days) {
  days = Math.min(Math.max(+days || 7, 1), 60);
  const rows = []; const items = new Map();
  for (let i = days - 1; i >= 0; i--) {
    const date = dstr(addDays(new Date(), -i));
    const os = db.orders.filter((o) => o.date === date && live(o));
    const done = os.filter((o) => o.status === 'done');
    rows.push({ date, orders: os.length, revenue: done.reduce((s, o) => s + o.total, 0),
      pending: os.filter((o) => o.status !== 'done').reduce((s, o) => s + o.total, 0),
      online: done.filter((o) => o.pay === 'online').reduce((s, o) => s + o.total, 0) });
    for (const o of os) for (const it of o.items) {
      const x = items.get(it.id) || { name: it.name, qty: 0, revenue: 0 };
      x.qty += it.qty; x.revenue += it.qty * it.price; items.set(it.id, x);
    }
  }
  return { rows, top: [...items.values()].sort((a, b) => b.qty - a.qty).slice(0, 10),
    totalRevenue: rows.reduce((s, r) => s + r.revenue, 0), totalOrders: rows.reduce((s, r) => s + r.orders, 0) };
}

function forecast() {
  const past = []; for (let i = 1; i <= 7; i++) past.push(dstr(addDays(new Date(), -i)));
  const pastOrders = db.orders.filter((o) => past.includes(o.date) && live(o));
  const activeDays = new Set(pastOrders.map((o) => o.date)).size;
  const today = todayOrders();
  const items = db.menu.map((m) => {
    const total = pastOrders.reduce((s, o) => s + (o.items.find((i) => i.id === m.id)?.qty || 0), 0);
    const avg = activeDays ? total / activeDays : 0;
    const ordered = usedQty(m.id);
    return { id: m.id, name: m.name, active: m.active, quota: m.quota, avg: Math.round(avg * 10) / 10,
      suggest: activeDays ? Math.max(ordered, Math.ceil(avg * 1.1)) : null, ordered };
  });
  const slots = db.settings.slots.map((t) => {
    const os = today.filter((o) => o.slot === t); const map = {};
    for (const o of os) for (const i of o.items) map[i.name] = (map[i.name] || 0) + i.qty;
    return { slot: t, orders: os.length, items: map };
  }).filter((s) => s.orders);
  return { activeDays, items, slots };
}

function upsertMenu(b, id) {
  const name = cleanStr(b.name, 60); const price = Number(b.price);
  if (!name) bad('Nhập tên món');
  if (!Number.isInteger(price) || price < 0 || price > 10000000) bad('Giá không hợp lệ');
  let quota = b.quota === '' || b.quota == null ? null : Number(b.quota);
  if (quota != null && (!Number.isInteger(quota) || quota < 0 || quota > 100000)) bad('Số lượng/ngày không hợp lệ');
  const data = { name, category: cleanStr(b.category, 30) || 'Khác', price, quota, active: b.active !== false };
  if (b.emoji !== undefined) data.emoji = [...cleanStr(b.emoji, 8)].slice(0, 2).join('');
  if (id) { const m = db.menu.find((x) => x.id === id) || bad('Không có món', 404); Object.assign(m, data); save(); return m; }
  const m = { id: 'm' + crypto.randomBytes(4).toString('hex'), ...data }; db.menu.push(m); save(); return m;
}

// ---------- tài khoản & phiên đăng nhập ----------
const hashTok = (t) => crypto.createHash('sha256').update(t).digest('hex');
function hashPw(pw, salt) { return crypto.scryptSync(pw, salt, 64).toString('hex'); }
function checkPw(user, pw) {
  const a = Buffer.from(hashPw(String(pw), user.salt), 'hex'), b = Buffer.from(user.hash, 'hex');
  return crypto.timingSafeEqual(a, b);
}
const fails = new Map();
function throttle(key) { // tối đa 8 lần sai / 5 phút cho mỗi IP+tài khoản
  const f = fails.get(key); if (f && Date.now() - f.t < 300000 && f.n >= 8) bad('Thử sai quá nhiều lần, vui lòng đợi vài phút', 429);
}
function noteFail(key) { const f = fails.get(key); if (!f || Date.now() - f.t >= 300000) fails.set(key, { n: 1, t: Date.now() }); else f.n++; }
const clientIp = (req) => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

function register(b, req) {
  const role = b.role; const name = cleanStr(b.name, 60); const pw = String(b.password ?? '');
  if (!['student', 'canteen'].includes(role)) bad('Vai trò không hợp lệ');
  if (name.length < 2) bad('Vui lòng nhập họ tên');
  if (pw.length < 6 || pw.length > 72) bad('Mật khẩu từ 6 đến 72 ký tự');
  const login = cleanStr(role === 'student' ? b.mssv : b.username, 20).toLowerCase();
  if (role === 'student' && !/^[0-9a-z]{6,15}$/.test(login)) bad('MSSV không hợp lệ (6-15 ký tự chữ/số)');
  if (role === 'canteen') {
    if (!/^[a-z0-9_.]{3,20}$/.test(login)) bad('Tên đăng nhập 3-20 ký tự: chữ thường, số, _ .');
    const key = 'reg:' + clientIp(req); throttle(key);
    if (String(b.code ?? '').trim() !== db.setupCode) { noteFail(key); bad('Mã đăng ký căn tin không đúng', 403); }
  }
  if (db.users.some((u) => u.role === role && u.login === login)) bad(role === 'student' ? 'MSSV này đã có tài khoản, hãy đăng nhập' : 'Tên đăng nhập đã tồn tại');
  const salt = crypto.randomBytes(16).toString('hex');
  const user = { id: crypto.randomUUID(), role, login, name, salt, hash: hashPw(pw, salt), createdAt: new Date().toISOString() };
  db.users.push(user); save();
  return user;
}
function loginUser(b, req) {
  const role = b.role; const login = cleanStr(role === 'student' ? b.mssv : b.username, 20).toLowerCase();
  const key = `login:${clientIp(req)}:${role}:${login}`; throttle(key);
  const u = db.users.find((x) => x.role === role && x.login === login);
  if (!u || !checkPw(u, b.password ?? '')) { noteFail(key); bad(role === 'student' ? 'Sai MSSV hoặc mật khẩu' : 'Sai tên đăng nhập hoặc mật khẩu', 401); }
  return u;
}
const SESSION_MS = 30 * 24 * 3600e3;
function startSession(user, req, res) {
  const t = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  for (const [k, v] of Object.entries(db.sessions)) if (v.exp < now) delete db.sessions[k];
  db.sessions[hashTok(t)] = { uid: user.id, exp: now + SESSION_MS }; save();
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `sid=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}${secure}`);
}
const sidOf = (req) => (/(?:^|;\s*)sid=([0-9a-f]{64})/.exec(req.headers.cookie || '') || [])[1];
function currentUser(req) {
  const t = sidOf(req); if (!t) return null;
  const s = db.sessions[hashTok(t)]; if (!s || s.exp < Date.now()) return null;
  return db.users.find((u) => u.id === s.uid) || null;
}
const pub = (u) => ({ role: u.role, login: u.login, name: u.name });
function need(req, role) {
  const u = currentUser(req); if (!u) bad('Vui lòng đăng nhập', 401);
  if (role && u.role !== role) bad('Không có quyền truy cập', 403);
  return u;
}

// ---------- router ----------
async function route(req, url, body, res) {
  const p = url.pathname; const m = req.method;
  let x;
  if (m === 'POST' && p === '/api/register') { const u = register(body, req); startSession(u, req, res); return pub(u); }
  if (m === 'POST' && p === '/api/login') { const u = loginUser(body, req); startSession(u, req, res); return pub(u); }
  if (m === 'POST' && p === '/api/logout') {
    const t = sidOf(req); if (t) { delete db.sessions[hashTok(t)]; save(); }
    res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'); return { ok: true };
  }
  if (m === 'GET' && p === '/api/me') { const u = currentUser(req); return u ? pub(u) : bad('Chưa đăng nhập', 401); }

  if (m === 'GET' && p === '/api/menu') { need(req); return menuView(); }
  if (m === 'GET' && p === '/api/pay-info') {
    need(req); const b = db.settings.bank;
    return b ? { enabled: true, bin: b.bin, bankName: BANKS[b.bin], account: b.account, holder: b.holder } : { enabled: false };
  }
  if (m === 'POST' && p === '/api/orders') return createOrder(body, need(req, 'student'));
  if (m === 'GET' && p === '/api/orders') {
    const u = need(req, 'student');
    return db.orders.filter((o) => o.uid === u.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30);
  }
  if ((x = p.match(/^\/api\/orders\/([\w-]+)\/(pay|cancel)$/)) && m === 'POST') {
    const u = need(req, 'student'); const o = findOrder(x[1]);
    if (o.uid !== u.id) bad('Không có quyền', 403);
    if (x[2] === 'pay') {
      if (o.pay !== 'online') bad('Đơn này thanh toán trực tiếp');
      if (!live(o)) bad('Đơn đã huỷ');
      if (!db.settings.bank) bad('Căn tin chưa thiết lập chuyển khoản');
      o.payClaimed = true; // sinh viên báo đã chuyển; căn tin đối chiếu app ngân hàng rồi mới xác nhận
    } else {
      if (o.status !== 'new') bad('Đơn đã được căn tin xử lý, không thể huỷ');
      o.status = 'cancelled'; if (o.paid) o.refund = true;
    }
    save(); return o;
  }

  if (p.startsWith('/api/canteen/')) {
    need(req, 'canteen');
    if (m === 'GET' && p === '/api/canteen/orders') {
      const date = url.searchParams.get('date') || dstr();
      return db.orders.filter((o) => o.date === date).sort((a, b) => a.slot.localeCompare(b.slot) || a.code.localeCompare(b.code));
    }
    if ((x = p.match(/^\/api\/canteen\/orders\/([\w-]+)$/)) && m === 'PATCH') {
      const o = findOrder(x[1]);
      if (body.action === 'next') {
        const n = FLOW[o.status]; if (!n) bad('Không thể chuyển tiếp');
        o.status = n; if (n === 'done') o.paid = true;
      } else if (body.action === 'cancel') {
        if (['done', 'cancelled'].includes(o.status)) bad('Không thể huỷ đơn này');
        o.status = 'cancelled'; if (o.paid) o.refund = true;
      } else if (body.action === 'paid') { o.paid = true; o.payClaimed = false; }
      else if (body.action === 'refunded') o.refund = false;
      else bad('Thao tác không hợp lệ');
      save(); return o;
    }
    if (m === 'GET' && p === '/api/canteen/menu') return db.menu.map((i) => ({ ...i, img: imgUrl(i), used: usedQty(i.id) }));
    if (m === 'POST' && p === '/api/canteen/menu') return upsertMenu(body);
    if ((x = p.match(/^\/api\/canteen\/menu\/(\w+)$/))) {
      if (m === 'PUT') return upsertMenu(body, x[1]);
      if (m === 'DELETE') {
        const i = db.menu.findIndex((k) => k.id === x[1]); if (i < 0) bad('Không có món', 404);
        db.menu[i].active = false; save(); return { ok: true }; // chỉ ẩn để giữ lịch sử đơn
      }
    }
    if (m === 'GET' && p === '/api/canteen/settings') return { bank: db.settings.bank, banks: BANKS };
    if (m === 'PUT' && p === '/api/canteen/settings') {
      if (body.bank === null) { db.settings.bank = null; save(); return { bank: null }; }
      const bin = String(body.bin ?? ''); const account = String(body.account ?? '').replace(/\s/g, '');
      const holder = cleanStr(body.holder, 40).toUpperCase();
      if (!BANKS[bin]) bad('Chọn ngân hàng');
      if (!/^\d{6,20}$/.test(account)) bad('Số tài khoản gồm 6-20 chữ số');
      if (holder.length < 2) bad('Nhập tên chủ tài khoản');
      db.settings.bank = { bin, account, holder }; save(); return { bank: db.settings.bank };
    }
    if ((x = p.match(/^\/api\/canteen\/menu\/(\w+)\/image$/)) && m === 'PUT') {
      const it = db.menu.find((k) => k.id === x[1]) || bad('Không có món', 404);
      const mt = /^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/.exec(String(body.data ?? '')) || bad('Ảnh phải là JPEG');
      const buf = Buffer.from(mt[1], 'base64');
      if (buf.length > 250000) bad('Ảnh quá lớn (tối đa 250 KB)');
      if (buf.length < 100 || buf[0] !== 0xff || buf[1] !== 0xd8) bad('Ảnh không hợp lệ');
      return imgStore.put(it.id, buf).then(() => { it.imgVer = Date.now(); save(); return { img: imgUrl(it) }; });
    }
    if (m === 'GET' && p === '/api/canteen/report') return report(url.searchParams.get('days'));
    if (m === 'GET' && p === '/api/canteen/forecast') return forecast();
  }
  bad('Không tìm thấy', 404);
}

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (code, data, type = 'application/json; charset=utf-8') => {
    res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', 'Cache-Control': type === 'image/jpeg' ? 'public, max-age=86400' : 'no-store' });
    res.end(typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
  };
  let im;
  if (req.method === 'GET' && (im = url.pathname.match(/^\/img\/(\w+)$/))) {
    const it = db.menu.find((k) => k.id === im[1]);
    if (!it || !it.imgVer) return send(404, 'Not found', 'text/plain');
    imgStore.get(it.id).then((buf) => {
      if (!buf) return send(404, 'Not found', 'text/plain');
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable' });
      res.end(buf);
    }).catch(() => send(500, 'Error', 'text/plain'));
    return;
  }
  if (url.pathname.startsWith('/api/')) {
    let raw = ''; let tooBig = false;
    const limit = /^\/api\/canteen\/menu\/\w+\/image$/.test(url.pathname) ? 400000 : 20000;
    req.on('data', (c) => { raw += c; if (raw.length > limit) { tooBig = true; req.destroy(); } });
    req.on('end', async () => {
      if (tooBig) return;
      try {
        let body = {}; if (raw) { try { body = JSON.parse(raw); } catch { bad('JSON không hợp lệ'); } }
        send(200, await route(req, url, body, res));
      } catch (e) {
        if (e instanceof HttpError) send(e.code, { error: e.message });
        else { console.error(e); send(500, { error: 'Lỗi máy chủ' }); }
      }
    });
    return;
  }
  let f = ({ '/': '/login.html', '/student': '/index.html', '/canteen': '/canteen.html' })[url.pathname] || url.pathname;
  const full = path.join(PUB, path.normalize(f));
  if (!full.startsWith(PUB + path.sep)) return send(403, 'Forbidden', 'text/plain');
  fs.readFile(full, (err, data) => err ? send(404, 'Not found', 'text/plain')
    : send(200, data, MIME[path.extname(full)] || 'application/octet-stream'));
});

load().then(() => server.listen(PORT, '0.0.0.0', () => {
  console.log(`UFM Canteen chạy tại cổng ${PORT} (lưu trữ: ${pool ? 'Postgres' : 'file JSON'})`);
  console.log(`Mã đăng ký tài khoản CĂN TIN (đưa cho nhân viên căn tin): ${db.setupCode}`);
})).catch((e) => { console.error('Không khởi động được:', e.message); process.exit(1); });
