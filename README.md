# NangRong Digital Studio — ระบบเก็บข้อมูลความต้องการลูกค้า

เว็บรับความต้องการลูกค้า (HTML + CSS + JavaScript ล้วน ไม่ต้อง build) เชื่อมกับ **Supabase** และเผยแพร่ด้วย **GitHub Pages**

- `index.html` — ฟอร์มลูกค้า (Create)
- `admin.html` — หน้าเจ้าหน้าที่: ล็อกอิน, สรุปตามสถานะ, ค้นหา/กรอง, เปลี่ยนสถานะ, โน้ตภายใน, ลบ, คัดลอกสรุป (Read / Update / Delete)

```
.
├── index.html
├── admin.html
├── css/style.css
├── js/
│   ├── supabase-client.js   ← ใส่ URL + anon key ที่นี่
│   ├── app.js               ← logic ฟอร์มลูกค้า
│   └── admin.js             ← logic หน้าแอดมิน
├── supabase/schema.sql      ← ตาราง + RLS + Realtime
└── README.md
```

## 1) ตั้งค่า Supabase

1. สร้างโปรเจกต์ที่ <https://supabase.com>
2. ไปที่ **SQL Editor** → วางเนื้อหา `supabase/schema.sql` ทั้งไฟล์ → **Run**
3. ไปที่ **Authentication → Users → Add user** สร้างบัญชีเจ้าหน้าที่ (อีเมล + รหัสผ่าน)
4. ปิดการสมัครสมาชิกเอง: **Authentication → Sign In / Providers → ปิด "Allow new users to sign up"**
   (สำคัญ: นโยบาย RLS ให้ผู้ที่ล็อกอินแล้วทุกคนอ่าน/แก้/ลบได้ ถ้าเปิดสมัครเสรี คนนอกจะเข้าถึงข้อมูลได้)
5. ไปที่ **Project Settings → API** คัดลอก **Project URL** และ **anon public key**
6. เปิด `js/supabase-client.js` แล้วแทนค่า:
   ```js
   const SUPABASE_URL = "https://xxxxxxxx.supabase.co";
   const SUPABASE_ANON_KEY = "eyJhbGciOi...";   // anon public เท่านั้น!
   ```

## 2) ทดสอบบน VS Code

1. เปิดโฟลเดอร์โปรเจกต์ใน VS Code → ติดตั้งส่วนขยาย **Live Server**
2. คลิกขวาที่ `index.html` → **Open with Live Server** (`http://127.0.0.1:5500`)
3. ทดสอบ: ส่งฟอร์ม → เปิด `admin.html` ล็อกอิน → เห็นรายการ → เปลี่ยนสถานะ/โน้ต → ลบ
4. เปิด DevTools (F12) → แท็บ Console ต้องไม่มี Error

> อย่าเปิดไฟล์ด้วย `file://` ตรง ๆ ให้รันผ่าน Live Server หรือ GitHub Pages เสมอ

## 3) ขึ้น GitHub + GitHub Pages

```bash
git init
git add .
git commit -m "Initial commit: customer requirement intake"
git branch -M main
git remote add origin https://github.com/<username>/<repo>.git
git push -u origin main
```

จากนั้นใน GitHub: **Settings → Pages → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**
รอ 1–2 นาที จะได้ลิงก์ `https://<username>.github.io/<repo>/`

**กัน Path / CORS ผิดหลังอัปโหลด**
- ทุกไฟล์ใช้ **relative path** (`css/style.css`, `js/app.js`) ไม่ขึ้นต้นด้วย `/` เพราะ GitHub Pages อยู่ใต้ `/<repo>/`
- ชื่อไฟล์/โฟลเดอร์บน GitHub Pages **แยกตัวพิมพ์เล็ก-ใหญ่** ให้ตรงกับที่อ้างใน HTML
- Supabase API อนุญาต request ข้ามโดเมนจากเบราว์เซอร์อยู่แล้ว จึงไม่ต้องตั้ง CORS เพิ่ม ปัญหาที่พบบ่อยคือ URL/key ผิด หรือเปิดผ่าน `file://`

## 4) ความปลอดภัยเบื้องต้น

| เรื่อง | แนวทางที่ใช้ |
|---|---|
| anon public key | เป็นกุญแจ "สาธารณะ" ฝังในโค้ดฝั่ง Frontend ได้ เพราะสิทธิ์จริงถูกจำกัดด้วย RLS |
| service_role key | **ห้ามใส่ในโค้ด/Repo** — ข้าม RLS ได้ทั้งหมด ใช้ฝั่งเซิร์ฟเวอร์เท่านั้น |
| ลูกค้า (anon) | `INSERT` ได้อย่างเดียว บังคับ `status='pending'` และห้ามตั้ง `internal_note`; **อ่าน/แก้/ลบไม่ได้** |
| เจ้าหน้าที่ | ล็อกอินผ่าน Supabase Auth จึงได้บทบาท `authenticated` ที่มีสิทธิ์อ่าน/แก้/ลบ |
| XSS | หน้าแอดมินแสดงข้อมูลลูกค้าด้วย `textContent` ไม่ใช้ `innerHTML` |
| ไฟล์แนบ | bucket private จำกัดชนิดและขนาดไฟล์ที่ฝั่งเซิร์ฟเวอร์; ลูกค้าอัปโหลดได้อย่างเดียว อ่านไม่ได้ |
| Spam | ฟอร์มมี honeypot ซ่อนไว้ (ถ้าต้องการเข้มขึ้นให้เพิ่ม CAPTCHA/Edge Function) |

## 5) Bonus ที่ทำแล้ว / ยังไม่ได้ทำ

- ✅ ปุ่ม **คัดลอกสรุปคำขอ** (ใน dialog หน้าแอดมิน)
- ✅ Realtime: หน้าแอดมินรีเฟรชอัตโนมัติเมื่อมีคำขอใหม่
- ⬜ อีเมล/Webhook แจ้งเตือน (ยังไม่ได้ทำ ต้องเลือกปลายทาง เช่น Discord/Slack/Line) — แนะนำ Database Webhook หรือ Edge Function ของ Supabase
- ✅ แนบไฟล์บรีฟ/ภาพตัวอย่าง (PDF, PNG, JPG, WEBP ≤ 5 MB) เก็บใน Supabase Storage bucket `attachments` แบบ **private** และเก็บ path ลงคอลัมน์ `attachment_path` เจ้าหน้าที่เปิดดูผ่านลิงก์ชั่วคราว 60 วินาที

## เช็กลิสต์ตรวจรับ

- [ ] รันผ่าน Live Server ไม่มี Error ใน Console, เพิ่ม-ดู-แก้-ลบได้จริง
- [ ] อัปโหลด GitHub พร้อม README และเปิด GitHub Pages แล้ว
- [ ] ใช้เฉพาะ anon key + RLS, ไม่มี service_role ในโค้ด
