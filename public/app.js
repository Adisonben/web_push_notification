// ── Web Push • Frontend ──────────────────────────────────────────────────────
// ลงทะเบียน service worker → ขอสิทธิ์ → subscribe → ส่ง subscription ให้ server

const $ = (id) => document.getElementById(id);
const btnSubscribe = $('btnSubscribe');
const btnUnsubscribe = $('btnUnsubscribe');
const btnSend = $('btnSend');

let swReg = null;          // ServiceWorkerRegistration
let vapidPublicKey = null; // public key จาก server

// ── ตัวช่วย log ──────────────────────────────────────────────────────────────
function log(msg, type = '') {
  const el = $('log');
  const time = new Date().toLocaleTimeString('th-TH');
  const line = document.createElement('div');
  line.innerHTML = `<span class="t">[${time}]</span> <span class="${type}">${msg}</span>`;
  el.appendChild(line);
  el.scrollTop = el.scrollHeight;
}

// ── ตัวช่วยอัปเดตแผงสถานะ ─────────────────────────────────────────────────────
function pill(text, cls) { return `<span class="pill ${cls}">${text}</span>`; }
function setStatus(id, html) { $(id).innerHTML = html; }

// แปลง VAPID public key (base64url) → Uint8Array — จุดที่คนพังบ่อยที่สุด!
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

// ── ตรวจการรองรับ + ลงทะเบียน service worker ─────────────────────────────────
async function init() {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  setStatus('stSupport', supported ? pill('รองรับ', 'ok') : pill('ไม่รองรับ', 'no'));
  if (!supported) {
    log('เบราว์เซอร์นี้ไม่รองรับ Web Push', 'err');
    btnSubscribe.disabled = true;
    return;
  }

  // สถานะสิทธิ์เริ่มต้น
  refreshPermission();

  try {
    swReg = await navigator.serviceWorker.register('/sw.js');
    setStatus('stSW', pill('ลงทะเบียนแล้ว', 'ok'));
    log('Service Worker ลงทะเบียนสำเร็จ', 'ok');
  } catch (err) {
    setStatus('stSW', pill('ล้มเหลว', 'no'));
    log('ลงทะเบียน SW ล้มเหลว: ' + err.message, 'err');
    return;
  }

  // ดึง VAPID public key จาก server
  try {
    const r = await fetch('/api/vapidPublicKey');
    vapidPublicKey = (await r.json()).publicKey;
    log('ได้ VAPID public key จาก server');
  } catch {
    log('ดึง VAPID public key ไม่ได้', 'err');
  }

  // เช็คว่าเคย subscribe ไว้แล้วหรือยัง
  const existing = await swReg.pushManager.getSubscription();
  reflectSubscription(existing);
  refreshCount();
}

function refreshPermission() {
  const p = Notification.permission; // 'granted' | 'denied' | 'default'
  const map = {
    granted: pill('granted', 'ok'),
    denied: pill('denied', 'no'),
    default: pill('ยังไม่ตอบ', 'idle'),
  };
  setStatus('stPerm', map[p]);
}

function reflectSubscription(sub) {
  if (sub) {
    setStatus('stSub', pill('สมัครแล้ว', 'ok'));
    setStatus('stEndpoint', sub.endpoint.slice(0, 60) + '…');
    btnSubscribe.disabled = true;
    btnUnsubscribe.disabled = false;
    btnSend.disabled = false;
  } else {
    setStatus('stSub', pill('ยังไม่สมัคร', 'idle'));
    setStatus('stEndpoint', '—');
    btnSubscribe.disabled = false;
    btnUnsubscribe.disabled = true;
    btnSend.disabled = true;
  }
}

async function refreshCount() {
  try {
    const r = await fetch('/api/count');
    $('stCount').textContent = (await r.json()).count + ' ราย';
  } catch {}
}

// ── สมัครรับแจ้งเตือน ─────────────────────────────────────────────────────────
async function subscribe() {
  btnSubscribe.disabled = true;
  try {
    const permission = await Notification.requestPermission();
    refreshPermission();
    if (permission !== 'granted') {
      log('ผู้ใช้ไม่อนุญาตแจ้งเตือน', 'err');
      btnSubscribe.disabled = false;
      return;
    }

    const sub = await swReg.pushManager.subscribe({
      userVisibleOnly: true, // จำเป็น: ทุก push ต้องแสดงให้ผู้ใช้เห็น
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });

    // ส่ง subscription ไปเก็บที่ server
    await fetch('/api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sub),
    });

    reflectSubscription(sub);
    refreshCount();
    log('สมัครสำเร็จ — ส่ง subscription ให้ server แล้ว', 'ok');
  } catch (err) {
    log('สมัครล้มเหลว: ' + err.message, 'err');
    btnSubscribe.disabled = false;
  }
}

// ── ยกเลิกรับแจ้งเตือน ────────────────────────────────────────────────────────
async function unsubscribe() {
  try {
    const sub = await swReg.pushManager.getSubscription();
    if (sub) {
      await fetch('/api/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      });
      await sub.unsubscribe();
      log('ยกเลิกการสมัครแล้ว');
    }
    reflectSubscription(null);
    refreshCount();
  } catch (err) {
    log('ยกเลิกล้มเหลว: ' + err.message, 'err');
  }
}

// ── ส่ง push ทดสอบ ────────────────────────────────────────────────────────────
async function send() {
  btnSend.disabled = true;
  try {
    const r = await fetch('/api/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: $('title').value, body: $('body').value }),
    });
    const data = await r.json();
    if (!r.ok) {
      log('ส่งไม่สำเร็จ: ' + (data.error || r.status), 'err');
    } else {
      log(`ส่งสำเร็จ ${data.sent} ราย (หมดอายุ ${data.expired})`, 'ok');
    }
    refreshCount();
  } catch (err) {
    log('ส่งล้มเหลว: ' + err.message, 'err');
  } finally {
    btnSend.disabled = false;
  }
}

btnSubscribe.addEventListener('click', subscribe);
btnUnsubscribe.addEventListener('click', unsubscribe);
btnSend.addEventListener('click', send);

init();
