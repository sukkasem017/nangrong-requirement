/* ------------------------------------------------------------------
 * supabase-client.js
 * ตั้งค่าการเชื่อมต่อ Supabase + ค่าคงที่ที่ใช้ร่วมกันทั้งสองหน้า
 *
 * ⚠️ ใช้ได้เฉพาะ "anon public key" เท่านั้น
 *    ห้ามนำ service_role key มาใส่ในไฟล์ฝั่ง Frontend เด็ดขาด
 *    (ความปลอดภัยของข้อมูลถูกควบคุมด้วย Row Level Security ใน supabase/schema.sql)
 * ------------------------------------------------------------------ */

const SUPABASE_URL = "https://swdloixmexwkgyuheosz.supabase.co"; // Project Settings > API > Project URL
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN3ZGxvaXhtZXh3a2d5dWhlb3N6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1NDk5NDYsImV4cCI6MjExMzEyNTk0Nn0.RajruGwOxDz0L1ajGbWa1ooNagIS0eN1O_JadqcEfQs"; // Project Settings > API > anon public

const isSupabaseConfigured =
  !SUPABASE_URL.includes("YOUR-PROJECT-REF") && !SUPABASE_ANON_KEY.startsWith("YOUR_");

// window.supabase มาจาก CDN (โหลดใน HTML ก่อนไฟล์นี้)
const db = isSupabaseConfigured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const TABLE = "customer_requirements";
const BUCKET = "attachments"; // private bucket, จำกัด 5 MB: pdf / png / jpg / webp
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_FILE_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];

/* ---------- ค่าคงที่ร่วม (ค่าที่เก็บในฐานข้อมูล -> ป้ายภาษาไทย) ---------- */
const SERVICE_TYPES = {
  corporate_website: "เว็บไซต์องค์กร",
  booking_shop: "ระบบจองคิว / ขายของออนไลน์",
  dashboard: "แดชบอร์ดจัดการข้อมูล",
  other: "อื่น ๆ",
};

const BUDGET_RANGES = {
  "<10k": "ต่ำกว่า 10,000 บาท",
  "10k-30k": "10,000 – 30,000 บาท",
  "30k-100k": "30,000 – 100,000 บาท",
  ">100k": "มากกว่า 100,000 บาท",
  undecided: "ยังไม่แน่ใจ / ขอคำแนะนำ",
};

const URGENCY = {
  low: "ไม่เร่งด่วน",
  normal: "ปกติ (1–2 เดือน)",
  urgent: "เร่งด่วน (ภายใน 1 เดือน)",
  asap: "ด่วนมาก (ภายใน 2 สัปดาห์)",
};

const STATUSES = {
  pending: "รอตรวจสอบ",
  reviewing: "กำลังประเมินราคา",
  quoted: "เสนอราคาแล้ว",
  completed: "เสร็จสิ้น",
};

const CONTACT_CHANNELS = {
  phone: "โทรศัพท์",
  line: "Line ID",
  email: "อีเมล",
};

/** แปลงค่าในฐานข้อมูลเป็นป้ายภาษาไทย (ถ้าไม่พบให้แสดงค่าเดิม) */
function label(map, key) {
  return (key && map[key]) || key || "-";
}
