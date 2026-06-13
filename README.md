# 🔔 Web Push Notification PWA (ทดลองได้จริง)

ตัวอย่างเว็บง่ายๆ ที่รับ **Web Push จริง** — server ยิงแจ้งเตือนเข้า Service Worker ได้แม้ปิดแท็บ/ปิดเบราว์เซอร์ไปแล้ว
เขียนด้วย **Node.js + Express + web-push** ฝั่งหน้าเว็บเป็น **Vanilla HTML/CSS/JS** ไม่มี build step

## กลไกโดยย่อ
```
หน้าเว็บ ── subscribe ──▶ server (เก็บ subscriptions.json)
                              │
ปุ่ม "ส่ง" ──▶ POST /api/send ─┘── web-push ──▶ Push Service ──▶ Service Worker ──▶ 🔔
```

---

## 1) รันบนเครื่อง (localhost)

> Push ทำงานบน `http://localhost` ได้โดยไม่ต้องมี HTTPS (เฉพาะ desktop บนเครื่องเดียวกัน)

```bash
npm install
npm run gen-vapid     # สร้าง VAPID keys → เขียนลง .env อัตโนมัติ (ทำครั้งเดียว)
npm start             # เปิด http://localhost:3000
```

ขั้นตอนทดสอบ:
1. เปิด `http://localhost:3000` ด้วย Chrome/Edge/Firefox
2. กด **"เปิดแจ้งเตือน"** → เลือก **อนุญาต**
3. กด **"ส่งแจ้งเตือน"** → ต้องเห็นแจ้งเตือนเด้งขึ้น
4. ลองปิดแท็บ แล้วกดส่งจากอีกแท็บ/เครื่องอื่น — ก็ยังเด้ง ✅

ดูสถานะทุกขั้น (สิทธิ์ / SW / endpoint) และ log ได้ในหน้าเว็บเอง

---

## 2) Deploy ขึ้น PaaS (สำหรับทดสอบมือถือ Android)

> มือถือ **ต้องมี HTTPS จริง** — PaaS ให้ HTTPS อัตโนมัติ ไม่ต้องตั้ง cert เอง

### เตรียม git + GitHub
```bash
git add -A
git commit -m "Web Push PWA"
# สร้าง repo บน GitHub แล้ว:
git remote add origin https://github.com/<user>/<repo>.git
git push -u origin main
```
> `.env` และ `subscriptions.json` ถูก `.gitignore` ไว้ — **คีย์ลับจะไม่หลุดขึ้น git**

### ตัวเลือก A — Render (ฟรี)
1. [render.com](https://render.com) → **New ▸ Web Service** → เชื่อม GitHub repo
2. ตั้งค่า:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
3. แท็บ **Environment** → เพิ่ม Environment Variables (เอาค่าจาก `.env` ในเครื่อง):
   - `VAPID_PUBLIC`
   - `VAPID_PRIVATE`
   - `VAPID_SUBJECT` = `mailto:อีเมลคุณ`
   - *(ไม่ต้องตั้ง `PORT` — Render กำหนดให้เอง)*
4. กด **Deploy** → ได้ URL `https://<app>.onrender.com`

### ตัวเลือก B — Railway
1. [railway.app](https://railway.app) → **New Project ▸ Deploy from GitHub repo**
2. แท็บ **Variables** → ใส่ `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT`
3. Railway รัน `npm start` ให้เอง → กด **Generate Domain** เพื่อได้ URL HTTPS

### ทดสอบบน Android
1. เปิด URL `https://...` ด้วย **Chrome บนมือถือ**
2. กด "เปิดแจ้งเตือน" → อนุญาต → กด "ส่งแจ้งเตือน"

> ⚠️ บน PaaS ฟรี ดิสก์เป็น ephemeral — `subscriptions.json` จะรีเซ็ตเมื่อ redeploy/หลับแล้วตื่น แค่กด "เปิดแจ้งเตือน" ใหม่ก็พอ
> ถ้าต้องการให้ persist จริง ค่อยเปลี่ยน storage เป็น Postgres ฟรีของ PaaS ภายหลัง

---

## โครงไฟล์
```
├─ server.js               Express: เสิร์ฟ static + API (subscribe / send / unsubscribe)
├─ scripts/
│  ├─ generate-vapid.js    สร้าง VAPID keys → .env
│  └─ generate-icons.js    สร้างไอคอน PNG
├─ public/
│  ├─ index.html           UI: ปุ่มเปิดแจ้งเตือน + ฟอร์มส่ง + แผงสถานะ + log
│  ├─ app.js               ลงทะเบียน SW, ขอสิทธิ์, subscribe, เรียก /api/send
│  ├─ sw.js                Service Worker: event 'push' + 'notificationclick'
│  ├─ manifest.json        PWA manifest
│  └─ icons/               icon-192.png / icon-512.png
├─ .env                    VAPID keys (ไม่ขึ้น git)
└─ subscriptions.json      ผู้สมัครรับแจ้งเตือน (ไม่ขึ้น git, สร้างอัตโนมัติ)
```

## API
| Method | Path | หน้าที่ |
|--------|------|--------|
| GET  | `/api/vapidPublicKey` | ส่ง public key ให้หน้าเว็บใช้ subscribe |
| POST | `/api/subscribe`      | บันทึก subscription |
| POST | `/api/unsubscribe`    | ลบ subscription |
| POST | `/api/send`           | ยิง push หาทุกราย `{title, body}` |
| GET  | `/api/count`          | จำนวนผู้สมัครปัจจุบัน |

## แก้ปัญหาที่เจอบ่อย
- **กดส่งแล้วไม่เด้ง** → เช็คว่าสิทธิ์เป็น `granted` และ Windows ไม่ได้เปิด Focus Assist/Do Not Disturb
- **`InvalidAccessError` ตอน subscribe** → VAPID public key บนหน้าเว็บกับใน `.env` ไม่ตรงกัน (เปลี่ยนคีย์แล้วต้อง subscribe ใหม่)
- **มือถือไม่ทำงาน** → ต้องเป็น `https://` เท่านั้น และใช้ Chrome (ไม่ใช่ in-app browser ของ LINE/FB)
