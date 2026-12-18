/* ------------------------------------------------------------------
 * admin.js — หน้าเจ้าหน้าที่ (admin.html)
 * Login (Supabase Auth) + Read / Update / Delete + สรุปสถานะ + ค้นหา/กรอง + Realtime
 * ------------------------------------------------------------------ */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const loginView = $("login-view");
  const dashView = $("dashboard-view");
  const logoutBtn = $("logout-btn");
  const dialog = $("detail-dialog");

  let rows = [];
  let currentId = null;
  let realtimeChannel = null;
  let reloadTimer = null;

  if (!isSupabaseConfigured) {
    $("config-warning").hidden = false;
    loginView.hidden = false;
    $("login-btn").disabled = true;
    return;
  }

  /* ---------- helpers ---------- */
  function showMsg(el, kind, text) {
    el.hidden = !text;
    el.className = "alert alert-" + kind;
    el.textContent = text || "";
  }

  function fmtDate(iso) {
    return new Date(iso).toLocaleString("th-TH", {
      timeZone: "Asia/Bangkok",
      day: "numeric", month: "short", year: "2-digit",
      hour: "2-digit", minute: "2-digit",
    });
  }

  // สร้าง element แบบปลอดภัย (ใช้ textContent เสมอ ป้องกัน XSS จากข้อมูลลูกค้า)
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    });
    children.flat().forEach((c) => c != null && node.append(c));
    return node;
  }

  /* ---------- Auth ---------- */
  async function showForSession(session) {
    const loggedIn = Boolean(session);
    loginView.hidden = loggedIn;
    dashView.hidden = !loggedIn;
    logoutBtn.hidden = !loggedIn;
    if (loggedIn) {
      await loadRows();
      subscribeRealtime();
    } else {
      unsubscribeRealtime();
      rows = [];
    }
  }

  $("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const status = $("login-status");
    const btn = $("login-btn");
    const email = $("login-email").value.trim();
    const password = $("login-password").value;
    if (!email || !password) return showMsg(status, "error", "กรุณากรอกอีเมลและรหัสผ่าน");

    btn.disabled = true;
    btn.classList.add("loading");
    showMsg(status, "info", "กำลังเข้าสู่ระบบ…");
    const { error } = await db.auth.signInWithPassword({ email, password });
    btn.disabled = false;
    btn.classList.remove("loading");
    if (error) return showMsg(status, "error", "เข้าสู่ระบบไม่สำเร็จ: อีเมลหรือรหัสผ่านไม่ถูกต้อง");
    showMsg(status, "info", "");
    $("login-password").value = "";
  });

  logoutBtn.addEventListener("click", () => db.auth.signOut());

  db.auth.onAuthStateChange((event, session) => {
    // เรียกซ้ำตอน TOKEN_REFRESHED ไม่จำเป็น
    if (event === "TOKEN_REFRESHED") return;
    showForSession(session);
  });

  /* ---------- Read ---------- */
  async function loadRows() {
    const status = $("list-status");
    showMsg(status, "info", "กำลังโหลดข้อมูล…");
    const { data, error } = await db
      .from(TABLE)
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      console.error(error);
      showMsg(status, "error", "โหลดข้อมูลไม่สำเร็จ: " + error.message);
      return;
    }
    showMsg(status, "info", "");
    rows = data || [];
    render();
  }
  $("refresh-btn").addEventListener("click", loadRows);

  /* ---------- Filters ---------- */
  Object.entries(STATUSES).forEach(([v, t]) => $("filter-status").append(new Option(t, v)));
  Object.entries(SERVICE_TYPES).forEach(([v, t]) => $("filter-service").append(new Option(t, v)));
  Object.entries(STATUSES).forEach(([v, t]) => $("dlg-status").append(new Option(t, v)));

  ["search", "filter-status", "filter-service"].forEach((id) =>
    $(id).addEventListener("input", render)
  );

  function filtered() {
    const q = $("search").value.trim().toLowerCase();
    const st = $("filter-status").value;
    const sv = $("filter-service").value;
    return rows.filter((r) => {
      if (st && r.status !== st) return false;
      if (sv && r.service_type !== sv) return false;
      if (!q) return true;
      const hay = [
        r.customer_name, r.company_name, r.phone, r.email,
        label(SERVICE_TYPES, r.service_type), r.requirements_detail,
      ].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }

  /* ---------- Render ---------- */
  function renderStats() {
    const box = $("stats");
    box.replaceChildren();
    const count = (s) => rows.filter((r) => r.status === s).length;
    const cards = [["", "ทั้งหมด", rows.length], ...Object.entries(STATUSES).map(([k, t]) => [k, t, count(k)])];
    cards.forEach(([key, text, n]) => {
      const active = $("filter-status").value === key;
      box.append(
        el("button", {
          type: "button",
          class: "stat" + (key ? " stat-" + key : "") + (active ? " active" : ""),
          "aria-pressed": String(active),
          onclick: () => { $("filter-status").value = key; render(); },
        }, el("span", { class: "stat-n", text: String(n) }), el("span", { class: "stat-t", text })),
      );
    });
  }

  function render() {
    renderStats();
    const list = filtered();
    const body = $("req-body");
    body.replaceChildren();

    list.forEach((r) => {
      const select = el("select", {
        class: "status-select s-" + r.status,
        "aria-label": "เปลี่ยนสถานะของ " + r.customer_name,
        onchange: (e) => updateRow(r.id, { status: e.target.value }, e.target),
      });
      Object.entries(STATUSES).forEach(([v, t]) => select.append(new Option(t, v, false, v === r.status)));

      body.append(
        el("tr", {},
          el("td", { "data-label": "วันที่ส่ง", text: fmtDate(r.created_at) }),
          el("td", { "data-label": "ลูกค้า" },
            el("strong", { text: r.customer_name }),
            r.company_name ? el("div", { class: "muted small", text: r.company_name }) : null,
            el("div", { class: "muted small", text: r.phone }),
          ),
          el("td", { "data-label": "ประเภทงาน", text: label(SERVICE_TYPES, r.service_type) }),
          el("td", { "data-label": "งบ", text: label(BUDGET_RANGES, r.budget_range) }),
          el("td", { "data-label": "ความเร่งด่วน" },
            el("span", { class: "pill u-" + r.urgency, text: label(URGENCY, r.urgency) })),
          el("td", { "data-label": "สถานะ" }, select),
          el("td", { class: "col-actions" },
            el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => openDialog(r.id) }, "ดู / แก้ไข"),
          ),
        ),
      );
    });

    $("empty-state").hidden = list.length > 0;
    $("req-table").hidden = list.length === 0;
    $("result-count").textContent = `แสดง ${list.length} จาก ${rows.length} รายการ`;
  }

  /* ---------- Update ---------- */
  async function updateRow(id, patch, control) {
    const status = $("list-status");
    if (control) control.disabled = true;
    // .select("id") เพื่อตรวจว่ามีแถวถูกอัปเดตจริง (ถ้า RLS ไม่อนุญาต จะได้ 0 แถวโดยไม่มี error)
    const { data, error } = await db.from(TABLE).update(patch).eq("id", id).select("id");
    if (control) control.disabled = false;
    if (error || !data || data.length === 0) {
      console.error(error);
      showMsg(status, "error", "บันทึกไม่สำเร็จ: " + (error ? error.message : "ไม่มีสิทธิ์แก้ไขข้อมูล (ตรวจสอบ RLS)"));
      await loadRows();
      return false;
    }
    const row = rows.find((r) => r.id === id);
    if (row) Object.assign(row, patch);
    showMsg(status, "info", "");
    render();
    return true;
  }

  /* ---------- Dialog (รายละเอียด / โน้ต / คัดลอก / ลบ) ---------- */
  function openDialog(id) {
    const r = rows.find((x) => x.id === id);
    if (!r) return;
    currentId = id;
    const info = $("dlg-info");
    info.replaceChildren();
    const add = (k, v, multiline) =>
      info.append(el("dt", { text: k }), el("dd", { class: multiline ? "pre" : "", text: v || "-" }));
    add("วันที่ส่ง", fmtDate(r.created_at));
    add("ชื่อ", r.customer_name);
    add("บริษัท", r.company_name);
    add("เบอร์โทร", r.phone);
    add("อีเมล", r.email);
    add("ช่องทางติดต่อ", r.contact_channel);
    add("ประเภทงาน", label(SERVICE_TYPES, r.service_type));
    add("งบประมาณ", label(BUDGET_RANGES, r.budget_range));
    add("ความเร่งด่วน", label(URGENCY, r.urgency));
    add("รายละเอียด", r.requirements_detail, true);
    info.append(el("dt", { text: "ไฟล์แนบ" }), el("dd", {},
      r.attachment_path
        ? el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => openAttachment(r.attachment_path) },
            "📎 เปิด " + r.attachment_path.split("/").pop())
        : "-"));
    $("dlg-status").value = r.status || "pending";
    $("dlg-note").value = r.internal_note || "";
    showMsg($("dlg-msg"), "info", "");
    dialog.showModal();
  }

  // bucket เป็น private: สร้างลิงก์ชั่วคราว (หมดอายุใน 60 วินาที) ให้เฉพาะเจ้าหน้าที่
  async function openAttachment(path) {
    const { data, error } = await db.storage.from(BUCKET).createSignedUrl(path, 60);
    if (error) return showMsg($("dlg-msg"), "error", "❌ เปิดไฟล์ไม่สำเร็จ: " + error.message);
    window.open(data.signedUrl, "_blank", "noopener");
  }

  $("dlg-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });

  $("dlg-save").addEventListener("click", async () => {
    const msg = $("dlg-msg");
    const btn = $("dlg-save");
    btn.disabled = true;
    const note = $("dlg-note").value.trim();
    const ok = await updateRow(currentId, {
      status: $("dlg-status").value,
      internal_note: note === "" ? null : note,
    });
    btn.disabled = false;
    showMsg(msg, ok ? "success" : "error", ok ? "✅ บันทึกเรียบร้อย" : "❌ บันทึกไม่สำเร็จ");
  });

  function summaryText(r) {
    return [
      `📌 คำขอใหม่ #${r.id} (${fmtDate(r.created_at)})`,
      `ลูกค้า: ${r.customer_name}${r.company_name ? " / " + r.company_name : ""}`,
      `โทร: ${r.phone}${r.email ? " | อีเมล: " + r.email : ""}`,
      `ช่องทางติดต่อ: ${r.contact_channel || "-"}`,
      `ประเภทงาน: ${label(SERVICE_TYPES, r.service_type)}`,
      `งบประมาณ: ${label(BUDGET_RANGES, r.budget_range)}`,
      `ความเร่งด่วน: ${label(URGENCY, r.urgency)}`,
      `สถานะ: ${label(STATUSES, r.status)}`,
      `รายละเอียด:\n${r.requirements_detail}`,
      r.attachment_path ? `ไฟล์แนบ: ${r.attachment_path.split("/").pop()} (เปิดดูได้ในหน้าแอดมิน)` : null,
      r.internal_note ? `โน้ตทีม: ${r.internal_note}` : null,
    ].filter(Boolean).join("\n");
  }

  $("dlg-copy").addEventListener("click", async () => {
    const r = rows.find((x) => x.id === currentId);
    if (!r) return;
    const text = summaryText(r);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // fallback สำหรับเบราว์เซอร์ที่ไม่อนุญาต clipboard API
      const ta = el("textarea", { style: "position:fixed;opacity:0" });
      ta.value = text;
      document.body.append(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    showMsg($("dlg-msg"), "success", "📋 คัดลอกสรุปคำขอแล้ว พร้อมวางส่งให้ทีม");
  });

  /* ---------- Delete (มีการยืนยันก่อน) ---------- */
  $("dlg-delete").addEventListener("click", async () => {
    const r = rows.find((x) => x.id === currentId);
    if (!r) return;
    if (!confirm(`ยืนยันลบคำขอของ "${r.customer_name}" ?\nการลบไม่สามารถย้อนกลับได้`)) return;
    const { data, error } = await db.from(TABLE).delete().eq("id", r.id).select("id");
    if (error || !data || data.length === 0) {
      showMsg($("dlg-msg"), "error", "❌ ลบไม่สำเร็จ: " + (error ? error.message : "ไม่มีสิทธิ์ลบข้อมูล (ตรวจสอบ RLS)"));
      return;
    }
    rows = rows.filter((x) => x.id !== r.id);
    dialog.close();
    render();
  });

  /* ---------- Realtime: เมื่อมีคำขอใหม่/แก้ไข/ลบ ให้โหลดรายการใหม่อัตโนมัติ ---------- */
  function subscribeRealtime() {
    if (realtimeChannel) return;
    realtimeChannel = db
      .channel("customer_requirements_changes")
      .on("postgres_changes", { event: "*", schema: "public", table: TABLE }, () => {
        clearTimeout(reloadTimer);
        reloadTimer = setTimeout(loadRows, 300); // debounce
      })
      .subscribe();
  }
  function unsubscribeRealtime() {
    if (realtimeChannel) {
      db.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }
  }

  /* ---------- init ---------- */
  db.auth.getSession().then(({ data }) => showForSession(data.session));
})();
