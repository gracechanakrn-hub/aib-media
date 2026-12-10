/* All in Bloom delivery form. Settings live in config.js. */
(function () {
  "use strict";

  var CFG = window.AIB_CONFIG || {};
  var TZ = "Asia/Bangkok";
  var DRAFT_KEY = "aib-delivery-draft-v1";
  var BANGKOK = "กรุงเทพมหานคร";
  var THAI_DAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
  var THAI_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

  var $ = function (id) { return document.getElementById(id); };
  var form = $("form");
  var state = { time: "", profile: null, liffReady: false, addr: null, flat: null, sending: false };

  /* ---------- time helpers (always Bangkok, whatever the phone is set to) ---------- */
  function bangkokNow() {
    var parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date());
    var o = {};
    parts.forEach(function (p) { o[p.type] = p.value; });
    return { date: o.year + "-" + o.month + "-" + o.day, time: o.hour + ":" + o.minute };
  }
  function addDays(iso, n) {
    var p = iso.split("-").map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
    return d.toISOString().slice(0, 10);
  }
  function validIso(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    var p = iso.split("-").map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    return d.getUTCFullYear() === p[0] && d.getUTCMonth() === p[1] - 1 && d.getUTCDate() === p[2];
  }
  function thaiDate(iso) {
    var p = iso.split("-").map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    return "วัน" + THAI_DAYS[d.getUTCDay()] + "ที่ " + p[2] + " " + THAI_MONTHS[p[1] - 1] + " " + (p[0] + 543);
  }
  function minDate() { return addDays(bangkokNow().date, Math.max(0, CFG.MIN_LEAD_DAYS || 0)); }
  function maxDate() { return addDays(bangkokNow().date, CFG.MAX_DAYS_AHEAD || 90); }

  /* ---------- field checks: each returns "" when fine, or the message to show ---------- */
  function normaliseMobile(raw) {
    var d = String(raw || "").replace(/[^\d+]/g, "");
    if (d.indexOf("+66") === 0) d = "0" + d.slice(3);
    else if (d.indexOf("66") === 0 && d.length === 11) d = "0" + d.slice(2);
    return d.replace(/\D/g, "");
  }
  function prettyMobile(digits) {
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return digits.slice(0, 3) + "-" + digits.slice(3);
    return digits.slice(0, 3) + "-" + digits.slice(3, 6) + "-" + digits.slice(6, 10);
  }
  function slotOpen(slot, dateIso) {
    var now = bangkokNow();
    return !(dateIso === now.date && slot.end && slot.end <= now.time);
  }

  var checks = {
    delivery_date: function () {
      var v = $("delivery_date").value;
      if (!v) return "กรุณาเลือกวันที่จัดส่ง";
      if (!validIso(v)) return "รูปแบบวันที่ไม่ถูกต้อง";
      if (v < minDate()) return (CFG.MIN_LEAD_DAYS > 0) ? "เลือกได้ตั้งแต่ " + thaiDate(minDate()) + " เป็นต้นไป" : "วันที่จัดส่งต้องไม่ใช่วันที่ผ่านมาแล้ว";
      if (v > maxDate()) return "เลือกวันที่ได้ไม่เกิน " + thaiDate(maxDate());
      return "";
    },
    delivery_time: function () {
      if (!state.time) return "กรุณาเลือกช่วงเวลาจัดส่ง";
      var slot = (CFG.TIME_SLOTS || []).filter(function (s) { return s.label === state.time; })[0];
      if (slot && !slotOpen(slot, $("delivery_date").value)) return "ช่วงเวลานี้ผ่านไปแล้ว กรุณาเลือกช่วงอื่นหรือเปลี่ยนวัน";
      return "";
    },
    receiver_name: function () {
      var v = $("receiver_name").value.trim();
      if (!v) return "กรุณากรอกชื่อผู้รับ";
      if (v.length < 2) return "ชื่อผู้รับสั้นเกินไป";
      if (/\d/.test(v)) return "ชื่อผู้รับไม่ควรมีตัวเลข";
      if (!/[A-Za-z฀-๿]/.test(v)) return "กรุณากรอกชื่อเป็นตัวอักษร";
      return "";
    },
    receiver_mobile: function () {
      var d = normaliseMobile($("receiver_mobile").value);
      if (!d) return "กรุณากรอกเบอร์มือถือผู้รับ";
      if (d.charAt(0) !== "0") return "เบอร์มือถือต้องขึ้นต้นด้วย 0";
      if (d.length !== 10) return "เบอร์มือถือต้องมี 10 หลัก (ตอนนี้ " + d.length + " หลัก)";
      if (!/^0[689]\d{8}$/.test(d)) return "เบอร์มือถือต้องขึ้นต้นด้วย 06, 08 หรือ 09";
      if (/^0(\d)\1{8}$/.test(d)) return "กรุณาตรวจสอบเบอร์มือถืออีกครั้ง";
      return "";
    },
    bouquet: function () {
      var v = bouquetValue();
      if (!v) return (CFG.BOUQUETS && CFG.BOUQUETS.length) ? "กรุณาเลือกช่อดอกไม้" : "กรุณากรอกชื่อช่อดอกไม้ที่เลือก";
      if (v.length < 2) return "ชื่อช่อดอกไม้สั้นเกินไป";
      return "";
    },
    address: function () {
      var v = $("address").value.trim();
      if (!v) return "กรุณากรอกรายละเอียดที่อยู่";
      if (v.length < 5) return "กรุณากรอกที่อยู่ให้ละเอียดขึ้น เช่น บ้านเลขที่ ซอย ถนน";
      if (!/\d/.test(v) && v.length < 12) return "กรุณาระบุบ้านเลขที่ หรือชื่ออาคาร/หมู่บ้าน";
      return "";
    },
    province: function () { return $("province").value ? "" : "กรุณาเลือกจังหวัด"; },
    district: function () { return $("district").value ? "" : "กรุณาเลือก" + labels().district; },
    subdistrict: function () { return $("subdistrict").value ? "" : "กรุณาเลือก" + labels().sub; },
    note: function () { return $("note").value.length > 300 ? "หมายเหตุยาวเกิน 300 ตัวอักษร" : ""; },
  };
  var ORDER = ["delivery_date", "delivery_time", "receiver_name", "receiver_mobile", "bouquet", "address", "province", "district", "subdistrict", "note"];

  function fieldEl(name) { return document.querySelector('[data-field="' + name + '"]'); }
  function showCheck(name) {
    var msg = checks[name]();
    var el = fieldEl(name);
    el.classList.toggle("invalid", !!msg);
    el.querySelector(".error").textContent = msg;
    var input = el.querySelector("input:not([hidden]), select:not([hidden]), textarea");
    if (input) input.setAttribute("aria-invalid", msg ? "true" : "false");
    return !msg;
  }
  function validateAll() {
    var firstBad = null;
    ORDER.forEach(function (n) { if (!showCheck(n) && !firstBad) firstBad = n; });
    return firstBad;
  }

  /* ---------- date + time ---------- */
  function setupDate() {
    var input = $("delivery_date");
    input.min = minDate();
    input.max = maxDate();
    var quick = $("quickDates");
    var today = bangkokNow().date;
    [["วันนี้", 0], ["พรุ่งนี้", 1], ["มะรืนนี้", 2]].forEach(function (q) {
      var iso = addDays(today, q[1]);
      if (iso < input.min || iso > input.max) return;
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = q[0];
      b.addEventListener("click", function () { input.value = iso; onDateChange(); });
      quick.appendChild(b);
    });
    input.addEventListener("change", onDateChange);
    input.addEventListener("blur", function () { showCheck("delivery_date"); });
  }
  function onDateChange() {
    var ok = showCheck("delivery_date");
    $("dateHint").textContent = ok ? thaiDate($("delivery_date").value) : "";
    renderSlots();
    if (state.time) showCheck("delivery_time");
    saveDraft();
  }
  function renderSlots() {
    var wrap = $("timeChips");
    var date = $("delivery_date").value;
    wrap.innerHTML = "";
    var anyOpen = false;
    (CFG.TIME_SLOTS || []).forEach(function (slot) {
      var open = slotOpen(slot, date);
      if (open) anyOpen = true;
      if (!open && state.time === slot.label) state.time = "";
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = slot.label;
      b.disabled = !open;
      b.setAttribute("aria-pressed", state.time === slot.label ? "true" : "false");
      b.addEventListener("click", function () {
        state.time = slot.label;
        renderSlots();
        showCheck("delivery_time");
        saveDraft();
      });
      wrap.appendChild(b);
    });
    $("timeHint").textContent = (date && !anyOpen) ? "วันนี้ปิดรับทุกช่วงเวลาแล้ว กรุณาเลือกวันถัดไป" : "";
  }

  /* ---------- bouquet ---------- */
  var OTHER = "__other__";
  function setupBouquet() {
    var list = CFG.BOUQUETS || [];
    var sel = $("bouquetSelect"), text = $("bouquet");
    if (!list.length) return;
    sel.hidden = false;
    text.hidden = true;
    $("bouquetLabel").setAttribute("for", "bouquetSelect");
    sel.appendChild(new Option("เลือกช่อดอกไม้", ""));
    list.forEach(function (name) { sel.appendChild(new Option(name, name)); });
    sel.appendChild(new Option("อื่น ๆ (พิมพ์ชื่อเอง)", OTHER));
    sel.addEventListener("change", function () {
      text.hidden = sel.value !== OTHER;
      if (!text.hidden) text.focus();
      showCheck("bouquet");
      saveDraft();
    });
  }
  function bouquetValue() {
    var sel = $("bouquetSelect");
    if (!sel.hidden && sel.value !== OTHER) return sel.value;
    return $("bouquet").value.trim();
  }

  /* ---------- address: province > district > sub-district, postcode filled in ---------- */
  function labels() {
    return $("province").value === BANGKOK ? { district: "เขต", sub: "แขวง" } : { district: "อำเภอ", sub: "ตำบล" };
  }
  function fillSelect(sel, items, placeholder) {
    sel.innerHTML = "";
    sel.appendChild(new Option(placeholder, ""));
    items.forEach(function (it) { sel.appendChild(new Option(it, it)); });
    sel.disabled = !items.length;
  }
  function thaiSort(a, b) { return a.localeCompare(b, "th"); }
  function setupAddress(data) {
    state.addr = data;
    var provinces = Object.keys(data).sort(thaiSort).filter(function (p) { return p !== BANGKOK; });
    fillSelect($("province"), [BANGKOK].concat(provinces), "เลือกจังหวัด");
    $("province").addEventListener("change", function () { onProvince(); saveDraft(); });
    $("district").addEventListener("change", function () { onDistrict(); saveDraft(); });
    $("subdistrict").addEventListener("change", function () { onSubdistrict(); saveDraft(); });
    setupSearch();
  }
  function onProvince() {
    var p = $("province").value, l = labels();
    $("districtLabel").firstChild.textContent = l.district;
    $("subdistrictLabel").firstChild.textContent = l.sub;
    fillSelect($("district"), p ? Object.keys(state.addr[p]).sort(thaiSort) : [], p ? "เลือก" + l.district : "เลือกจังหวัดก่อน");
    fillSelect($("subdistrict"), [], "เลือก" + l.district + "ก่อน");
    setPostcode("");
    if (p) showCheck("province");
  }
  function onDistrict() {
    var p = $("province").value, d = $("district").value, l = labels();
    var subs = (p && d) ? state.addr[p][d].map(function (r) { return r[0]; }).sort(thaiSort) : [];
    fillSelect($("subdistrict"), subs, d ? "เลือก" + l.sub : "เลือก" + l.district + "ก่อน");
    setPostcode("");
    if (d) showCheck("district");
  }
  function onSubdistrict() {
    setPostcode(lookupPostcode());
    if ($("subdistrict").value) showCheck("subdistrict");
  }
  function lookupPostcode() {
    var p = $("province").value, d = $("district").value, s = $("subdistrict").value;
    if (!p || !d || !s) return "";
    var row = state.addr[p][d].filter(function (r) { return r[0] === s; })[0];
    return row ? row[1] : "";
  }
  function setPostcode(z) {
    var el = $("postcode");
    el.hidden = !z;
    el.textContent = z ? "รหัสไปรษณีย์ " + z : "";
    el.dataset.value = z || "";
  }
  function selectArea(p, d, s) {
    if (!state.addr[p] || !state.addr[p][d]) return false;
    $("province").value = p; onProvince();
    $("district").value = d; onDistrict();
    $("subdistrict").value = s; onSubdistrict();
    return $("subdistrict").value === s;
  }

  function setupSearch() {
    var input = $("addrSearch"), list = $("suggestions"), active = -1, results = [];
    function flat() {
      if (state.flat) return state.flat;
      var out = [];
      Object.keys(state.addr).forEach(function (p) {
        Object.keys(state.addr[p]).forEach(function (d) {
          state.addr[p][d].forEach(function (r) { out.push({ p: p, d: d, s: r[0], z: r[1], hay: r[0] + " " + d + " " + p + " " + r[1] }); });
        });
      });
      return (state.flat = out);
    }
    function close() { list.hidden = true; input.setAttribute("aria-expanded", "false"); active = -1; }
    function render() {
      list.innerHTML = "";
      if (!results.length) {
        var li = document.createElement("li");
        li.textContent = "ไม่พบพื้นที่ที่ตรงกัน ลองพิมพ์ใหม่ หรือเลือกจากช่องด้านล่าง";
        li.style.cursor = "default";
        list.appendChild(li);
      }
      results.forEach(function (r, i) {
        var li = document.createElement("li");
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", i === active ? "true" : "false");
        li.textContent = r.s + " ";
        var small = document.createElement("small");
        small.textContent = "› " + r.d + " › " + r.p + " " + r.z;
        li.appendChild(small);
        li.addEventListener("mousedown", function (e) { e.preventDefault(); pick(r); });
        list.appendChild(li);
      });
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
    }
    function pick(r) {
      selectArea(r.p, r.d, r.s);
      input.value = "";
      close();
      saveDraft();
      $("note").focus({ preventScroll: true });
      $("subdistrict").scrollIntoView({ block: "center", behavior: "smooth" });
    }
    input.addEventListener("input", function () {
      var tokens = input.value.trim().split(/\s+/).filter(Boolean);
      if (!tokens.length || tokens.join("").length < 2) { close(); return; }
      var first = tokens[0];
      results = flat().filter(function (r) { return tokens.every(function (t) { return r.hay.indexOf(t) !== -1; }); });
      results.sort(function (a, b) {
        var sa = a.s.indexOf(first) === 0 ? 0 : a.d.indexOf(first) === 0 ? 1 : 2;
        var sb = b.s.indexOf(first) === 0 ? 0 : b.d.indexOf(first) === 0 ? 1 : 2;
        return sa - sb || thaiSort(a.s, b.s);
      });
      results = results.slice(0, 30);
      active = -1;
      render();
    });
    input.addEventListener("keydown", function (e) {
      if (list.hidden || !results.length) return;
      if (e.key === "ArrowDown") { active = Math.min(active + 1, results.length - 1); render(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { active = Math.max(active - 1, 0); render(); e.preventDefault(); }
      else if (e.key === "Enter") { pick(results[Math.max(active, 0)]); e.preventDefault(); }
      else if (e.key === "Escape") close();
    });
    input.addEventListener("blur", function () { setTimeout(close, 120); });
  }

  /* ---------- small field behaviours ---------- */
  function setupInputs() {
    var mobile = $("receiver_mobile");
    mobile.addEventListener("input", function () {
      mobile.value = prettyMobile(normaliseMobile(mobile.value).slice(0, 10));
      if (fieldEl("receiver_mobile").classList.contains("invalid")) showCheck("receiver_mobile");
    });
    ["receiver_name", "receiver_mobile", "bouquet", "address", "note"].forEach(function (id) {
      var el = $(id);
      el.addEventListener("blur", function () { if (el.value.trim() || fieldEl(id).classList.contains("invalid")) showCheck(id); saveDraft(); });
      el.addEventListener("input", function () { if (fieldEl(id).classList.contains("invalid")) showCheck(id); });
    });
    $("note").addEventListener("input", function () { $("noteCount").textContent = $("note").value.length; });
    form.addEventListener("submit", function (e) { e.preventDefault(); review(); });
  }

  /* ---------- draft, so a customer who leaves the page does not start over ---------- */
  function saveDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        date: $("delivery_date").value, time: state.time, name: $("receiver_name").value, mobile: $("receiver_mobile").value,
        bouquetSel: $("bouquetSelect").value, bouquet: $("bouquet").value, address: $("address").value,
        p: $("province").value, d: $("district").value, s: $("subdistrict").value, note: $("note").value,
      }));
    } catch (e) { /* private mode: the form still works */ }
  }
  function loadDraft() {
    var d;
    try { d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch (e) { d = null; }
    if (!d) return;
    if (d.date && validIso(d.date) && d.date >= minDate() && d.date <= maxDate()) $("delivery_date").value = d.date;
    state.time = d.time || "";
    $("receiver_name").value = d.name || "";
    $("receiver_mobile").value = d.mobile || "";
    $("bouquet").value = d.bouquet || "";
    if (!$("bouquetSelect").hidden && d.bouquetSel) {
      $("bouquetSelect").value = d.bouquetSel;
      $("bouquet").hidden = $("bouquetSelect").value !== OTHER;
    }
    $("address").value = d.address || "";
    if (d.p) selectArea(d.p, d.d || "", d.s || "");
    if ($("delivery_date").value) $("dateHint").textContent = thaiDate($("delivery_date").value);
    $("note").value = d.note || "";
    $("noteCount").textContent = $("note").value.length;
  }
  function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* nothing to clear */ } }

  /* ---------- review + send ---------- */
  function collect() {
    var now = bangkokNow();
    return {
      submitted_at: now.date + " " + now.time,
      line_user_id: state.profile ? state.profile.userId : "",
      line_name: state.profile ? state.profile.displayName : "",
      delivery_date: $("delivery_date").value,
      delivery_time: state.time,
      receiver_name: $("receiver_name").value.trim().replace(/\s+/g, " "),
      receiver_mobile: normaliseMobile($("receiver_mobile").value),
      bouquet: bouquetValue(),
      address: $("address").value.trim().replace(/\s+/g, " "),
      subdistrict: $("subdistrict").value,
      district: $("district").value,
      province: $("province").value,
      postcode: $("postcode").dataset.value || "",
      note: $("note").value.trim(),
    };
  }
  function fullAddress(d) {
    var l = d.province === BANGKOK ? ["แขวง", "เขต", ""] : ["ต.", "อ.", "จ."];
    return d.address + " " + l[0] + d.subdistrict + " " + l[1] + d.district + " " + l[2] + d.province + " " + d.postcode;
  }
  function review() {
    var bad = validateAll();
    if (bad) {
      var el = fieldEl(bad);
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      var input = el.querySelector("input:not([hidden]), select:not([hidden]), textarea, button");
      if (input) input.focus({ preventScroll: true });
      return;
    }
    var d = collect();
    var rows = [
      ["วันที่จัดส่ง", thaiDate(d.delivery_date)], ["ช่วงเวลา", d.delivery_time], ["ผู้รับ", d.receiver_name],
      ["เบอร์มือถือ", prettyMobile(d.receiver_mobile)], ["ช่อดอกไม้", d.bouquet], ["สถานที่จัดส่ง", fullAddress(d)],
    ];
    if (d.note) rows.push(["หมายเหตุ", d.note]);
    var dl = $("summary");
    dl.innerHTML = "";
    rows.forEach(function (r) {
      var div = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = r[0]; dd.textContent = r[1];
      div.appendChild(dt); div.appendChild(dd); dl.appendChild(div);
    });
    $("sendError").hidden = true;
    $("sheet").hidden = false;
    $("sendBtn").focus();
  }
  function chatSummary(d) {
    return ["ข้อมูลจัดส่ง All in Bloom", "วันที่: " + thaiDate(d.delivery_date), "เวลา: " + d.delivery_time,
      "ผู้รับ: " + d.receiver_name, "โทร: " + prettyMobile(d.receiver_mobile), "ช่อดอกไม้: " + d.bouquet,
      "ที่อยู่: " + fullAddress(d)].concat(d.note ? ["หมายเหตุ: " + d.note] : []).join("\n");
  }
  function send() {
    if (state.sending) return;
    var bad = validateAll();
    if (bad) { $("sheet").hidden = true; review(); return; }
    var d = collect();
    var btn = $("sendBtn"), err = $("sendError");
    state.sending = true;
    btn.disabled = true;
    btn.textContent = "กำลังส่ง…";
    err.hidden = true;

    var post;
    if (!CFG.WEBHOOK_URL) {
      console.info("AIB delivery form, test mode. Would send:", d);
      post = new Promise(function (ok) { setTimeout(ok, 400); });
    } else {
      // Form-encoded on purpose: the browser sends it without a CORS preflight.
      post = fetch(CFG.WEBHOOK_URL, { method: "POST", body: new URLSearchParams(d) }).then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      }).then(function (reply) {
        // Only a clear "saved" from the sheet counts. Anything else is shown to the customer as not sent.
        if (!reply || reply.ok !== true) throw new Error((reply && reply.error) || "not saved");
      });
    }
    post.then(function () {
      clearDraft();
      var inChat = state.liffReady && window.liff && liff.isInClient() && ["utou", "group", "room"].indexOf((liff.getContext() || {}).type) !== -1;
      if (!inChat) return;
      return liff.sendMessages([{ type: "text", text: chatSummary(d) }]).catch(function () { /* row is saved; the chat copy is a bonus */ });
    }).then(function () {
      $("sheet").hidden = true;
      form.hidden = true;
      $("bar").hidden = true;
      $("done").hidden = false;
      window.scrollTo(0, 0);
    }).catch(function () {
      err.textContent = "ส่งข้อมูลไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง หากยังไม่ได้ กรุณาแจ้งแอดมินทางแชตค่ะ";
      err.hidden = false;
    }).then(function () {
      state.sending = false;
      btn.disabled = false;
      btn.textContent = "ยืนยันและส่งข้อมูล";
    });
  }

  function showBanner(text) {
    var b = $("testBanner");
    b.textContent = b.hidden ? "โหมดทดสอบ: " + text : b.textContent + " · " + text;
    b.hidden = false;
  }

  /* ---------- LINE ---------- */
  function initLiff() {
    if (!CFG.LIFF_ID || !window.liff) { showBanner("ยังไม่ได้เชื่อมกับ LINE"); return Promise.resolve(); }
    return liff.init({ liffId: CFG.LIFF_ID }).then(function () {
      if (!liff.isLoggedIn()) {
        if (!liff.isInClient()) { liff.login({ redirectUri: location.href }); return new Promise(function () {}); }
        return;
      }
      state.liffReady = true;
      return liff.getProfile().then(function (p) { state.profile = p; });
    }).catch(function (e) {
      console.warn("LIFF could not start; the form still works.", e);
    });
  }

  /* ---------- start ---------- */
  function start() {
    $("reviewBtn").addEventListener("click", review);
    $("sendBtn").addEventListener("click", send);
    $("editBtn").addEventListener("click", function () { $("sheet").hidden = true; });
    $("sheet").addEventListener("click", function (e) { if (e.target === $("sheet") && !state.sending) $("sheet").hidden = true; });
    $("closeBtn").addEventListener("click", function () {
      if (window.liff && state.liffReady && liff.isInClient()) liff.closeWindow(); else window.close();
    });
    if (!CFG.WEBHOOK_URL) {
      showBanner("ข้อมูลที่กรอกจะยังไม่ถูกบันทึก");
      $("doneTitle").textContent = "ทดสอบสำเร็จ (ยังไม่ได้บันทึก)";
      $("doneText").textContent = "หน้านี้ยังไม่ได้เชื่อมกับตารางของร้าน ข้อมูลนี้ไม่ได้ถูกส่งไปที่ใด";
    }
    setupDate();
    setupBouquet();
    setupInputs();

    Promise.all([
      fetch("thai_address.json").then(function (r) { if (!r.ok) throw new Error("address data"); return r.json(); }),
      initLiff(),
    ]).then(function (res) {
      setupAddress(res[0]);
      loadDraft();
      renderSlots();
      $("loading").hidden = true;
      form.hidden = false;
      $("bar").hidden = false;
    }).catch(function () {
      $("loading").textContent = "โหลดข้อมูลไม่สำเร็จ กรุณาปิดแล้วเปิดหน้านี้ใหม่อีกครั้ง";
    });
  }

  start();
})();
