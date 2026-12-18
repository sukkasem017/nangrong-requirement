/* ------------------------------------------------------------------
 * app.js — หน้าฟอร์มลูกค้า (index.html)
 * หน้าที่: เติมตัวเลือก, ตรวจสอบข้อมูล (validation), บันทึกลง Supabase (Create)
 * ------------------------------------------------------------------ */
(function () {
  "use strict";

  const form = document.getElementById("req-form");
  const statusBox = document.getElementById("form-status");
  const submitBtn = document.getElementById("submit-btn");
  const btnLabel = submitBtn.querySelector(".btn-label");
  const contactType = document.getElementById("contact_type");
  const handleWrap = document.getElementById("contact_handle_wrap");
  const handleInput = document.getElementById("contact_handle");
  const handleLabel = handleWrap.querySelector("label");
  const detail = document.getElementById("requirements_detail");
  const detailCount = document.getElementById("detail-count");

  const slip = document.getElementById("slip");
  const stamp = document.getElementById("slip-stamp");
  let sent = false; // true หลังส่งสำเร็จ: ใบสรุปยังคงแสดงสิ่งที่ส่ง พร้อมตราประทับ

  document.getElementById("slip-date").textContent = new Date().toLocaleDateString("th-TH", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok",
  });

  document.getElementById("year").textContent = new Date().getFullYear();
  if (!isSupabaseConfigured) document.getElementById("config-warning").hidden = false;

  /* ---------- เติมตัวเลือกใน dropdown จากค่าคงที่ ---------- */
  function fillSelect(id, map, selected) {
    const el = document.getElementById(id);
    Object.entries(map).forEach(([value, text]) => {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = text;
      if (value === selected) opt.selected = true;
      el.appendChild(opt);
    });
  }
  fillSelect("service_type", SERVICE_TYPES);
  fillSelect("budget_range", BUDGET_RANGES);
  fillSelect("urgency", URGENCY, "normal");

  /* ---------- UI helpers ---------- */
  contactType.addEventListener("change", syncContactHandle);
  function syncContactHandle() {
    const isLine = contactType.value === "line";
    handleWrap.hidden = !isLine;
    handleLabel.innerHTML = 'Line ID <span class="req">*</span>';
    if (!isLine) {
      handleInput.value = "";
      setError("contact_handle", "");
    }
  }
  syncContactHandle();

  detail.addEventListener("input", () => {
    detailCount.textContent = detail.value.length;
  });

  function setError(name, message) {
    const p = form.querySelector(`[data-error-for="${name}"]`);
    const input = form.elements[name];
    if (p) p.textContent = message;
    if (input) input.classList.toggle("invalid", Boolean(message));
  }

  function showStatus(kind, message) {
    statusBox.hidden = false;
    statusBox.className = "alert alert-" + kind;
    statusBox.textContent = message;
  }

  function setLoading(loading) {
    submitBtn.disabled = loading;
    submitBtn.classList.toggle("loading", loading);
    btnLabel.textContent = loading ? "กำลังบันทึก…" : "ส่งความต้องการ";
  }

  /* ---------- ใบสรุปความต้องการ (อัปเดตสดตามที่พิมพ์) ---------- */
  function slipSet(key, text) {
    slip.querySelector(`[data-slip="${key}"]`).textContent = text;
  }
  function selectedText(name) {
    const s = form.elements[name];
    return s.value ? s.options[s.selectedIndex].text : "";
  }
  function updateSlip() {
    const v = readValues();
    slipSet("who", [v.customer_name.trim(), v.company_name.trim()].filter(Boolean).join(" / "));
    slipSet("phone", v.phone.trim());
    slipSet("contact", v.contact_type === "line"
      ? "Line: " + (v.contact_handle.trim() || "…")
      : selectedText("contact_type"));
    slipSet("service", selectedText("service_type"));
    slipSet("budget", selectedText("budget_range"));
    slipSet("urgency", selectedText("urgency"));
    slipSet("detail", v.requirements_detail.trim());
    const f = form.elements.attachment.files[0];
    slipSet("file", f ? f.name : "");
  }
  function onEdit() {
    if (sent) { sent = false; stamp.hidden = true; }
    updateSlip();
  }
  form.addEventListener("input", onEdit);
  form.addEventListener("change", onEdit);
  document.getElementById("reset-btn").addEventListener("click", () => {
    sent = false;
    stamp.hidden = true;
  });

  /* ---------- Validation ---------- */
  const PHONE_RE = /^(0\d{8,9}|\+66\d{8,9})$/; // 02xxxxxxx, 08xxxxxxxx, +668xxxxxxxx
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function validate(values) {
    const errors = {};
    if (!values.customer_name.trim()) errors.customer_name = "กรุณากรอกชื่อ-นามสกุล";

    const phone = values.phone.replace(/[\s-]/g, "");
    if (!phone) errors.phone = "กรุณากรอกเบอร์โทรศัพท์";
    else if (!PHONE_RE.test(phone)) errors.phone = "รูปแบบเบอร์โทรไม่ถูกต้อง เช่น 081-234-5678";

    const email = values.email.trim();
    if (email && !EMAIL_RE.test(email)) errors.email = "รูปแบบอีเมลไม่ถูกต้อง";
    if (values.contact_type === "email" && !email) errors.email = "กรุณากรอกอีเมลเพราะเลือกให้ติดต่อทางอีเมล";

    if (values.contact_type === "line" && !values.contact_handle.trim())
      errors.contact_handle = "กรุณากรอก Line ID";

    if (!values.service_type) errors.service_type = "กรุณาเลือกประเภทงาน";

    const d = values.requirements_detail.trim();
    if (!d) errors.requirements_detail = "กรุณาอธิบายความต้องการ";
    else if (d.length < 10) errors.requirements_detail = "กรุณาอธิบายอย่างน้อย 10 ตัวอักษร";

    const file = form.elements.attachment.files[0];
    if (file && !ALLOWED_FILE_TYPES.includes(file.type)) errors.attachment = "รองรับเฉพาะไฟล์ PDF, PNG, JPG, WEBP";
    else if (file && file.size > MAX_FILE_BYTES) errors.attachment = "ไฟล์ใหญ่เกิน 5 MB";

    return errors;
  }

  const FIELDS = [
    "customer_name", "company_name", "phone", "email", "contact_type",
    "contact_handle", "service_type", "budget_range", "urgency", "requirements_detail", "website", "attachment",
  ];
  function readValues() {
    const v = {};
    FIELDS.forEach((n) => (v[n] = n === "attachment" ? "" : form.elements[n].value));
    return v;
  }

  // ตรวจทีละช่องเมื่อออกจากช่อง (blur) เพื่อให้ผู้ใช้เห็นข้อผิดพลาดเร็ว
  ["customer_name", "phone", "email", "service_type", "requirements_detail", "contact_handle", "attachment"].forEach((n) => {
    form.elements[n].addEventListener("blur", () => {
      const errs = validate(readValues());
      setError(n, errs[n] || "");
    });
  });

  /* ---------- Submit (Create) ---------- */
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    statusBox.hidden = true;

    const values = readValues();
    const errors = validate(values);
    FIELDS.forEach((n) => setError(n, errors[n] || ""));
    const firstInvalid = Object.keys(errors)[0];
    if (firstInvalid) {
      form.elements[firstInvalid].focus();
      showStatus("error", "กรุณาตรวจสอบข้อมูลที่กรอกอีกครั้ง");
      return;
    }

    // Honeypot: ถ้าบอทกรอกช่องซ่อน ให้แกล้งทำเป็นสำเร็จโดยไม่บันทึก
    if (values.website) {
      showStatus("success", "บันทึกความต้องการของคุณเรียบร้อยแล้ว");
      form.reset();
      return;
    }

    if (!isSupabaseConfigured) {
      showStatus("error", "ยังไม่ได้ตั้งค่า Supabase (ดู js/supabase-client.js)");
      return;
    }

    const orNull = (s) => (s.trim() === "" ? null : s.trim());
    const channelText =
      values.contact_type === "line"
        ? `Line: ${values.contact_handle.trim()}`
        : label(CONTACT_CHANNELS, values.contact_type);

    // ไม่ส่ง status / internal_note — ให้ฐานข้อมูลใช้ค่าเริ่มต้น 'pending' และ RLS บังคับซ้ำอีกชั้น
    const payload = {
      customer_name: values.customer_name.trim(),
      company_name: orNull(values.company_name),
      phone: values.phone.replace(/[\s-]/g, ""),
      email: orNull(values.email),
      contact_channel: channelText,
      service_type: values.service_type,
      budget_range: orNull(values.budget_range),
      urgency: values.urgency,
      requirements_detail: values.requirements_detail.trim(),
    };

    setLoading(true);
    showStatus("info", "กำลังบันทึกข้อมูล กรุณารอสักครู่…");
    try {
      // อัปโหลดไฟล์แนบ (ถ้ามี) ไปที่ Storage ก่อน แล้วเก็บ path ลงตาราง
      const file = form.elements.attachment.files[0];
      if (file) {
        showStatus("info", "กำลังอัปโหลดไฟล์แนบ…");
        // Storage key ใช้ได้เฉพาะ ASCII ที่ปลอดภัย: ตัดอักขระอื่นออก ถ้าชื่อไม่เหลือให้ใช้ "attachment"
        const ext = (file.name.match(/\.[A-Za-z0-9]{2,5}$/) || [""])[0].toLowerCase();
        const base = file.name.replace(/\.[^.]*$/, "").replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60);
        const safe = (base || "attachment") + ext;
        const path = `${crypto.randomUUID()}/${safe}`;
        const up = await db.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
        if (up.error) throw up.error;
        payload.attachment_path = path;
        showStatus("info", "กำลังบันทึกข้อมูล กรุณารอสักครู่…");
      }

      // หมายเหตุ: ไม่ต่อ .select() เพราะ anon ไม่มีสิทธิ์อ่านข้อมูล (ตาม RLS)
      const { error } = await db.from(TABLE).insert(payload);
      if (error) throw error;

      showStatus("success", "✅ บันทึกความต้องการของคุณเรียบร้อยแล้ว ทีมงานจะติดต่อกลับโดยเร็วที่สุด");
      sent = true;
      stamp.hidden = false;
      form.reset();
      detailCount.textContent = "0";
      syncContactHandle();
      statusBox.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (err) {
      console.error("insert failed:", err);
      const msg =
        err && err.code === "42501"
          ? "ไม่มีสิทธิ์บันทึกข้อมูล (ตรวจสอบนโยบาย RLS ของตาราง)"
          : err && err.message && /fetch|network/i.test(err.message)
          ? "เชื่อมต่ออินเทอร์เน็ตหรือเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่"
          : "เกิดข้อผิดพลาดในการบันทึก: " + ((err && err.message) || "ไม่ทราบสาเหตุ");
      showStatus("error", "❌ " + msg);
    } finally {
      setLoading(false);
    }
  });

  form.addEventListener("reset", () => {
    FIELDS.forEach((n) => setError(n, ""));
    // รอให้ reset เสร็จก่อนค่อย sync UI
    setTimeout(() => {
      detailCount.textContent = "0";
      syncContactHandle();
      if (!sent) updateSlip();
    }, 0);
  });

  updateSlip();
})();
