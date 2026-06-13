// สร้าง VAPID keys สำหรับ Web Push แล้วเขียนลงไฟล์ .env (ถ้ายังไม่มี)
// รันด้วย:  npm run gen-vapid
const fs = require('fs');
const path = require('path');
const webpush = require('web-push');

const envPath = path.join(__dirname, '..', '.env');
const keys = webpush.generateVAPIDKeys();

// ถ้ามี .env อยู่แล้วและมี VAPID_PRIVATE อยู่ จะไม่เขียนทับ เพื่อกันคีย์เดิมหาย
if (fs.existsSync(envPath) && /VAPID_PRIVATE=\S/.test(fs.readFileSync(envPath, 'utf8'))) {
  console.log('พบ .env ที่มี VAPID keys อยู่แล้ว — ไม่เขียนทับ');
  console.log('ถ้าต้องการสร้างใหม่ ให้ลบบรรทัด VAPID_* ใน .env ก่อน');
  process.exit(0);
}

const contents =
  `# VAPID keys สำหรับ Web Push (สร้างโดย scripts/generate-vapid.js)\n` +
  `# อย่า commit ไฟล์นี้ขึ้น git — บน PaaS ให้ตั้งค่าเป็น Environment Variables แทน\n` +
  `VAPID_PUBLIC=${keys.publicKey}\n` +
  `VAPID_PRIVATE=${keys.privateKey}\n` +
  `VAPID_SUBJECT=mailto:you@example.com\n` +
  `PORT=3000\n`;

fs.writeFileSync(envPath, contents, 'utf8');
console.log('สร้าง .env พร้อม VAPID keys เรียบร้อย');
console.log('Public key:', keys.publicKey);
