// ── Web Push Notification • Backend ─────────────────────────────────────────
// หน้าที่: (1) เสิร์ฟไฟล์เว็บใน public/  (2) เก็บ subscription  (3) ยิง push
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const express = require('express');
const webpush = require('web-push');

const app = express();
const PORT = process.env.PORT || 3000;
const SUBS_FILE = path.join(__dirname, 'subscriptions.json');

// ── ตั้งค่า VAPID ────────────────────────────────────────────────────────────
const { VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT } = process.env;
if (!VAPID_PUBLIC || !VAPID_PRIVATE) {
  console.error('❌ ไม่พบ VAPID keys — รัน `npm run gen-vapid` หรือ ตั้งค่า env var VAPID_PUBLIC/VAPID_PRIVATE');
  process.exit(1);
}
webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:you@example.com', VAPID_PUBLIC, VAPID_PRIVATE);

// ── เก็บ/อ่าน subscription จากไฟล์ JSON ──────────────────────────────────────
function loadSubs() {
  try {
    return JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8'));
  } catch {
    return []; // ไฟล์ยังไม่มี หรืออ่านไม่ได้ → เริ่มจาก array ว่าง
  }
}
function saveSubs(subs) {
  fs.writeFileSync(SUBS_FILE, JSON.stringify(subs, null, 2), 'utf8');
}
let subscriptions = loadSubs();

// ── Middleware ───────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── API ──────────────────────────────────────────────────────────────────────

// ส่ง public key ให้ฝั่งหน้าเว็บใช้ตอน subscribe
app.get('/api/vapidPublicKey', (req, res) => {
  res.json({ publicKey: VAPID_PUBLIC });
});

// บันทึก subscription (กันซ้ำด้วย endpoint)
app.post('/api/subscribe', (req, res) => {
  const sub = req.body;
  if (!sub || !sub.endpoint) {
    return res.status(400).json({ error: 'subscription ไม่ถูกต้อง' });
  }
  const exists = subscriptions.some((s) => s.endpoint === sub.endpoint);
  if (!exists) {
    subscriptions.push(sub);
    saveSubs(subscriptions);
    console.log(`➕ subscribe ใหม่ (รวม ${subscriptions.length} ราย)`);
  }
  res.status(201).json({ ok: true, count: subscriptions.length });
});

// ลบ subscription (ตอนกด "ปิดแจ้งเตือน")
app.post('/api/unsubscribe', (req, res) => {
  const { endpoint } = req.body || {};
  const before = subscriptions.length;
  subscriptions = subscriptions.filter((s) => s.endpoint !== endpoint);
  if (subscriptions.length !== before) saveSubs(subscriptions);
  res.json({ ok: true, count: subscriptions.length });
});

// ยิง push หาทุก subscription ที่เก็บไว้
app.post('/api/send', async (req, res) => {
  const { title, body, url } = req.body || {};
  if (subscriptions.length === 0) {
    return res.status(400).json({ error: 'ยังไม่มีผู้สมัครรับแจ้งเตือน — กด "เปิดแจ้งเตือน" ก่อน' });
  }

  const payload = JSON.stringify({
    title: title || 'ทดสอบ Web Push',
    body: body || 'นี่คือการแจ้งเตือนทดสอบ 🔔',
    url: url || '/',
  });

  let sent = 0;
  const expired = [];
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(sub, payload);
        sent++;
      } catch (err) {
        // 404/410 = subscription หมดอายุ/ถูกถอน → เก็บไว้ลบทิ้ง
        if (err.statusCode === 404 || err.statusCode === 410) {
          expired.push(sub.endpoint);
        } else {
          console.error('ส่งล้มเหลว:', err.statusCode, err.body || err.message);
        }
      }
    })
  );

  // ลบตัวที่หมดอายุออกจากรายชื่อ
  if (expired.length) {
    subscriptions = subscriptions.filter((s) => !expired.includes(s.endpoint));
    saveSubs(subscriptions);
  }

  console.log(`📤 ส่งสำเร็จ ${sent}/${sent + expired.length} ราย (ลบหมดอายุ ${expired.length})`);
  res.json({ ok: true, sent, expired: expired.length, total: subscriptions.length });
});

// จำนวนผู้สมัครปัจจุบัน (ให้แผงสถานะเรียกดู)
app.get('/api/count', (req, res) => {
  res.json({ count: subscriptions.length });
});

app.listen(PORT, () => {
  console.log(`✅ Web Push server รันที่ http://localhost:${PORT}`);
  console.log(`   ผู้สมัครที่โหลดจากไฟล์: ${subscriptions.length} ราย`);
});
