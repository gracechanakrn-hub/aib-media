/* All in Bloom, Valentine 2027 order form. Settings live in config.js; the menu and orders come from the tracker. */
(function () {
  "use strict";

  var CFG = window.AIB_CONFIG || {};
  var DEMO = !CFG.LIFF_ID || !CFG.SAVE_URL;
  var CUSTOM = "Customized";
  var BANGKOK = "กรุงเทพมหานคร";
  var DAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
  var MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  var SLOT_TH = { "Before 8:00": "ก่อน 8:00", "After 18:00": "หลัง 18:00" };

  var FLOWER = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="8" cy="3.6" r="2.7"/><circle cx="12.2" cy="6.6" r="2.7"/><circle cx="10.6" cy="11.5" r="2.7"/><circle cx="5.4" cy="11.5" r="2.7"/><circle cx="3.8" cy="6.6" r="2.7"/><circle cx="8" cy="8" r="1.5" fill="#6B4E4F"/></svg>';

  var $ = function (id) { return document.getElementById(id); };
  var data = null;      // what the tracker sent
  var areas = null;     // province > district > sub-district
  var flatAreas = null;
  var editing = null;   // the order being changed, or null for a new one
  var pick = {};        // design, date, time
  var newAddress = true;
  var requestId = "";
  var sending = false;

  /* ---------- small helpers ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function parts(iso) { return iso.split("-").map(Number); }
  function weekday(iso) { var p = parts(iso); return DAYS[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()]; }
  function thaiDate(iso) { var p = parts(iso); return "วัน" + weekday(iso) + "ที่ " + p[2] + " " + MONTHS[p[1] - 1] + " " + (p[0] + 543); }
  function slotText(s) { return SLOT_TH[s] || s.replace("-", " – "); }
  function designName(label) {
    if (label === CUSTOM) return "ออกแบบเอง (Customized)";
    var cut = label.indexOf(" | ");
    return cut < 0 ? label : label.slice(cut + 3);
  }
  function days() {
    var out = [], p = parts(data.firstDay), last = data.lastDay;
    for (var i = 0; i < 10; i++) {
      var iso = new Date(Date.UTC(p[0], p[1] - 1, p[2] + i)).toISOString().slice(0, 10);
      if (iso > last) break;
      out.push(iso);
    }
    return out;
  }
  function digits(raw) {
    var d = String(raw || "").replace(/[^\d+]/g, "");
    if (d.indexOf("+66") === 0) d = "0" + d.slice(3);
    else if (d.indexOf("66") === 0 && d.length === 11) d = "0" + d.slice(2);
    return d.replace(/\D/g, "");
  }
  function pretty(d) {
    if (d.length <= 3) return d;
    if (d.length <= 6) return d.slice(0, 3) + "-" + d.slice(3);
    return d.slice(0, 3) + "-" + d.slice(3, 6) + "-" + d.slice(6, 10);
  }

  /* ---------- checks: "" when fine, otherwise the message ---------- */
  var checks = {
    design: function () { return pick.design ? "" : "กรุณาเลือกช่อดอกไม้"; },
    date: function () {
      if (!pick.date) return "กรุณาเลือกวันที่จัดส่ง";
      return pick.date > data.today ? "" : "วันนี้ปิดรับแล้ว กรุณาเลือกวันอื่นหรือแจ้งแอดมินทางแชต";
    },
    time: function () { return pick.time ? "" : "กรุณาเลือกช่วงเวลาจัดส่ง"; },
    receiver: function () { return $("receiver").value.trim().length >= 2 ? "" : "กรุณากรอกชื่อผู้รับ"; },
    mobile: function () {
      var d = digits($("mobile").value);
      if (!d) return "กรุณากรอกเบอร์มือถือผู้รับ";
      if (d.length !== 10) return "เบอร์มือถือต้องมี 10 หลัก (ตอนนี้ " + d.length + " หลัก)";
      return /^0[689]\d{8}$/.test(d) ? "" : "เบอร์มือถือต้องขึ้นต้นด้วย 06, 08 หรือ 09";
    },
    address: function () {
      if (!newAddress) return "";
      return $("address").value.trim().length >= 5 ? "" : "กรุณากรอกที่อยู่ให้ละเอียด เช่น บ้านเลขที่ ซอย ถนน";
    },
    province: function () { return !newAddress || $("province").value ? "" : "กรุณาเลือกจังหวัด"; },
    district: function () { return !newAddress || $("district").value ? "" : "กรุณาเลือก" + words().district; },
    subdistrict: function () { return !newAddress || $("subdistrict").value ? "" : "กรุณาเลือก" + words().sub; },
    note: function () { return pick.design === CUSTOM && !$("note").value.trim() ? "กรุณาบอกรายละเอียดช่อที่ตกลงกับแอดมินไว้" : ""; },
  };
  var ORDER = ["design", "date", "time", "receiver", "mobile", "address", "province", "district", "subdistrict", "note"];
  function field(name) { return document.querySelector('[data-field="' + name + '"]'); }
  function check(name, message) {
    var msg = message || checks[name](), f = field(name);
    f.classList.toggle("invalid", !!msg);
    f.querySelector(".error").textContent = msg;
    return !msg;
  }
  function recheck(name) { if (field(name).classList.contains("invalid")) check(name); }
  function goTo(name) { field(name).scrollIntoView({ block: "center", behavior: "smooth" }); }

  /* ---------- choices ---------- */
  function chips(wrapId, name, options, label, closed) {
    var wrap = $(wrapId);
    wrap.innerHTML = "";
    options.forEach(function (value) {
      var b = el("button", "chip", label(value));
      b.type = "button";
      b.disabled = !!closed && closed(value);
      b.setAttribute("aria-pressed", String(pick[name] === value));
      b.addEventListener("click", function () {
        pick[name] = value;
        Array.prototype.forEach.call(wrap.children, function (c) { c.setAttribute("aria-pressed", String(c === b)); });
        check(name);
      });
      wrap.appendChild(b);
    });
  }
  function showDesigns() {
    var wrap = $("designs"), fixed = !!(editing && editing.matched);
    wrap.hidden = fixed;
    $("designFixed").hidden = !fixed;
    $("designHint").textContent = fixed ? "หากต้องการเปลี่ยนช่อดอกไม้ กรุณาแจ้งแอดมินทางแชตค่ะ" : "";
    if (fixed) { $("designFixed").textContent = designName(pick.design); noteWords(); return; }
    wrap.innerHTML = "";
    var list = data.designs.slice();
    if (editing && pick.design !== CUSTOM && !list.some(function (d) { return d.label === pick.design; })) {
      list.unshift({ label: pick.design, name: designName(pick.design), price: "", photo: "" });
    }
    list.concat([{ label: CUSTOM, name: "ออกแบบเอง", sub: "ตามที่คุยในแชต" }]).forEach(function (d) {
      var b = el("button", "design"), pic = el("div", "pic"), text = el("div", "text", d.name);
      b.type = "button";
      pic.innerHTML = FLOWER;
      if (d.photo) {
        var img = el("img");
        img.alt = "";
        img.loading = "lazy";
        img.onerror = function () { img.remove(); };
        img.src = d.photo;
        pic.appendChild(img);
      }
      var sub = d.sub || (Number(d.price) ? "฿" + Number(d.price).toLocaleString("en-US") : "");
      if (sub) text.appendChild(el("small", "", sub));
      b.appendChild(pic);
      b.appendChild(text);
      b.setAttribute("aria-pressed", String(pick.design === d.label));
      b.addEventListener("click", function () {
        pick.design = d.label;
        Array.prototype.forEach.call(wrap.children, function (c) { c.setAttribute("aria-pressed", String(c === b)); });
        check("design");
        noteWords();
      });
      wrap.appendChild(b);
    });
    noteWords();
  }
  function noteWords() {
    var custom = pick.design === CUSTOM;
    $("noteLabel").textContent = custom ? "รายละเอียดช่อและหมายเหตุ" : "หมายเหตุ";
    $("noteReq").hidden = !custom;
    $("note").placeholder = custom ? "เช่น กุหลาบแดง 30 ดอก ห่อกระดาษขาว" : "เช่น ฝากไว้ที่ล็อบบี้ โทรก่อนส่ง";
    recheck("note");
  }

  /* ---------- address ---------- */
  function words() { return $("province").value === BANGKOK ? { district: "เขต", sub: "แขวง" } : { district: "อำเภอ", sub: "ตำบล" }; }
  function byThai(a, b) { return a.localeCompare(b, "th"); }
  function fill(sel, items, placeholder) {
    sel.innerHTML = "";
    sel.appendChild(new Option(placeholder, ""));
    items.forEach(function (it) { sel.appendChild(new Option(it, it)); });
    sel.disabled = !items.length;
  }
  function onProvince() {
    var p = $("province").value, w = words();
    $("districtLabel").firstChild.textContent = w.district;
    $("subdistrictLabel").firstChild.textContent = w.sub;
    fill($("district"), p ? Object.keys(areas[p]).sort(byThai) : [], p ? "เลือก" + w.district : "เลือกจังหวัดก่อน");
    fill($("subdistrict"), [], "เลือก" + w.district + "ก่อน");
    postcode();
    recheck("province");
  }
  function onDistrict() {
    var p = $("province").value, d = $("district").value, w = words();
    fill($("subdistrict"), p && d ? areas[p][d].map(function (r) { return r[0]; }).sort(byThai) : [], d ? "เลือก" + w.sub : "เลือก" + w.district + "ก่อน");
    postcode();
    recheck("district");
  }
  function postcode() {
    var p = $("province").value, d = $("district").value, s = $("subdistrict").value;
    var row = p && d && s ? areas[p][d].filter(function (r) { return r[0] === s; })[0] : null;
    $("postcode").hidden = !row;
    $("postcode").textContent = row ? "รหัสไปรษณีย์ " + row[1] : "";
    if (s) recheck("subdistrict");
    return row ? row[1] : "";
  }
  function setArea(p, d, s) {
    $("province").value = p; onProvince();
    $("district").value = d; onDistrict();
    $("subdistrict").value = s; postcode();
    ["province", "district", "subdistrict"].forEach(recheck);
  }
  function fullAddress() {
    if (!newAddress) return $("addressText").textContent;
    var p = $("province").value, w = p === BANGKOK ? ["แขวง", "เขต", ""] : ["ต.", "อ.", "จ."];
    return $("address").value.trim().replace(/\s+/g, " ") + " " + w[0] + $("subdistrict").value + " " + w[1] + $("district").value + " " + w[2] + p + " " + postcode();
  }
  function setupSearch() {
    var input = $("addrSearch"), list = $("suggestions"), active = -1, results = [];
    function all() {
      if (flatAreas) return flatAreas;
      flatAreas = [];
      Object.keys(areas).forEach(function (p) {
        Object.keys(areas[p]).forEach(function (d) {
          areas[p][d].forEach(function (r) { flatAreas.push({ p: p, d: d, s: r[0], z: r[1], hay: [r[0], d, p, r[1]].join(" ") }); });
        });
      });
      return flatAreas;
    }
    function close() { list.hidden = true; input.setAttribute("aria-expanded", "false"); active = -1; }
    function choose(r) { setArea(r.p, r.d, r.s); input.value = ""; close(); }
    function draw() {
      list.innerHTML = "";
      if (!results.length) list.appendChild(el("li", "", "ไม่พบพื้นที่ที่ตรงกัน ลองพิมพ์ใหม่ หรือเลือกจากช่องด้านล่าง"));
      results.forEach(function (r, i) {
        var li = el("li", "", r.s + " ");
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", String(i === active));
        li.appendChild(el("small", "", "› " + r.d + " › " + r.p + " " + r.z));
        li.addEventListener("mousedown", function (e) { e.preventDefault(); choose(r); });
        list.appendChild(li);
      });
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
    }
    input.addEventListener("input", function () {
      var t = input.value.trim().split(/\s+/).filter(Boolean);
      if (t.join("").length < 2) { close(); return; }
      function rank(r) { return r.s.indexOf(t[0]) === 0 ? 0 : r.d.indexOf(t[0]) === 0 ? 1 : 2; }
      results = all().filter(function (r) { return t.every(function (x) { return r.hay.indexOf(x) !== -1; }); })
        .sort(function (a, b) { return rank(a) - rank(b) || byThai(a.s, b.s); }).slice(0, 30);
      active = -1;
      draw();
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") e.preventDefault();
      if (list.hidden || !results.length) return;
      if (e.key === "ArrowDown") { active = Math.min(active + 1, results.length - 1); draw(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { active = Math.max(active - 1, 0); draw(); e.preventDefault(); }
      else if (e.key === "Enter") choose(results[Math.max(active, 0)]);
      else if (e.key === "Escape") close();
    });
    input.addEventListener("blur", function () { setTimeout(close, 120); });
  }
  function showAddress(fresh) {
    newAddress = fresh;
    $("addressNow").hidden = fresh;
    $("addressFields").hidden = !fresh;
  }

  /* ---------- screens ---------- */
  function screen(name) {
    ["loading", "list", "form", "done"].forEach(function (id) { $(id).hidden = id !== name; });
    $("bar").hidden = name !== "form";
    $("sheet").hidden = true;
    window.scrollTo(0, 0);
  }
  function statusOf(o) {
    if (o.cancelled) return ["ยกเลิกแล้ว", ""];
    if (o.pending) return ["รอแอดมินอนุมัติการแก้ไข", ""];
    if (o.matched) return ["ยืนยันแล้ว", "ok"];
    return ["รอยืนยันการชำระเงิน", ""];
  }
  function showList() {
    var wrap = $("orders");
    wrap.innerHTML = "";
    data.orders.slice().reverse().forEach(function (o) {
      var box = el("div", "order"), top = el("div", "top"), st = statusOf(o);
      top.appendChild(el("b", "", o.orderId || designName(o.design)));
      top.appendChild(el("span", "status " + st[1], st[0]));
      box.appendChild(top);
      if (o.orderId) box.appendChild(el("p", "", designName(o.design)));
      box.appendChild(el("p", "", (o.date ? thaiDate(o.date) : "-") + " · " + slotText(o.time)));
      box.appendChild(el("p", "soft", o.receiver + " · " + pretty(o.mobile)));
      box.appendChild(el("p", "soft", o.address));
      if (o.editable) {
        var b = el("button", "btn ghost", o.matched ? "แก้ไขวัน เวลา หรือที่อยู่" : "แก้ไขข้อมูล");
        b.type = "button";
        b.addEventListener("click", function () { openForm(o); });
        box.appendChild(b);
      } else if (!o.cancelled) {
        box.appendChild(el("p", "soft", "หากต้องการแก้ไข กรุณาแจ้งแอดมินทางแชตค่ะ"));
      }
      wrap.appendChild(box);
    });
    screen("list");
  }
  function openForm(order) {
    editing = order;
    requestId = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    var v = Object.assign({ design: "", date: "", time: "", receiver: "", mobile: "", address: "", note: "" }, order, (order && order.pending) || {});
    pick = { design: v.design, date: v.date, time: data.slots.indexOf(v.time) < 0 ? "" : v.time };
    $("receiver").value = v.receiver;
    $("mobile").value = pretty(v.mobile);
    $("note").value = v.note;
    $("noteCount").textContent = v.note.length;
    $("address").value = "";
    $("addressText").textContent = v.address;
    setArea("", "", "");
    showAddress(!v.address);
    ORDER.forEach(function (n) { field(n).classList.remove("invalid"); });
    showDesigns();
    chips("dateChips", "date", days(), function (d) { return weekday(d) + " " + parts(d)[2] + " ก.พ."; }, function (d) { return d <= data.today; });
    chips("timeChips", "time", data.slots, slotText);
    $("backBtn").hidden = !data.orders.length;
    screen("form");
  }

  /* ---------- review and send ---------- */
  function collect() {
    return {
      action: "save", request: requestId, form: editing ? editing.form : "", design: pick.design, date: pick.date, time: pick.time,
      receiver: $("receiver").value.trim(), mobile: digits($("mobile").value), address: fullAddress(),
      sameAddress: newAddress ? "no" : "yes", note: $("note").value.trim(),
    };
  }
  function rowsOf(d) {
    var rows = [["ช่อดอกไม้", designName(d.design)], ["วันที่จัดส่ง", thaiDate(d.date)], ["ช่วงเวลา", slotText(d.time)], ["ผู้รับ", d.receiver],
      ["เบอร์มือถือ", pretty(d.mobile)], ["สถานที่จัดส่ง", d.address]];
    if (d.note) rows.push(["หมายเหตุ", d.note]);
    return rows;
  }
  function review() {
    var bad = ORDER.filter(function (n) { return !check(n); })[0];
    if (bad) { goTo(bad); return; }
    var dl = $("summary");
    dl.innerHTML = "";
    rowsOf(collect()).forEach(function (r) {
      var div = el("div");
      div.appendChild(el("dt", "", r[0]));
      div.appendChild(el("dd", "", r[1]));
      dl.appendChild(div);
    });
    $("sendError").hidden = true;
    $("sheet").hidden = false;
    $("sendBtn").focus();
  }
  var DONE = {
    received: ["ได้รับข้อมูลแล้วค่ะ", "กรุณาโอนเงินและส่งสลิปในแชต ออเดอร์จะยืนยันเมื่อแอดมินตรวจสลิปแล้วค่ะ"],
    changed: ["แก้ไขเรียบร้อยแล้วค่ะ", "ทางร้านจะจัดส่งตามข้อมูลล่าสุดค่ะ"],
    approval: ["ส่งคำขอแก้ไขแล้วค่ะ", "ร้านเริ่มเตรียมดอกไม้ของวันนั้นแล้ว แอดมินจะตรวจสอบและแจ้งผลทางแชต ระหว่างนี้ยังใช้ข้อมูลเดิมค่ะ"],
    same: ["ข้อมูลเหมือนเดิมค่ะ", "ไม่มีรายการที่เปลี่ยนแปลง"],
  };
  var ERRORS = {
    closed: "ออเดอร์นี้แก้ไขในหน้านี้ไม่ได้แล้ว กรุณาแจ้งแอดมินทางแชตค่ะ",
    limit: "มีฟอร์มที่รอยืนยันหลายรายการแล้ว กรุณาแจ้งแอดมินทางแชตค่ะ",
    login: "หมดเวลาเชื่อมต่อกับ LINE กรุณาปิดแล้วเปิดหน้านี้ใหม่ค่ะ",
  };
  function send() {
    if (sending) return;
    var d = collect(), btn = $("sendBtn"), err = $("sendError"), title = editing ? "แก้ไขออเดอร์ " + (editing.orderId || "") : "ออเดอร์วาเลนไทน์";
    sending = true;
    btn.disabled = true;
    btn.textContent = "กำลังส่ง…";
    err.hidden = true;
    ask(d).then(function (reply) {
      if (!reply.ok) {
        if (checks[reply.error]) {
          $("sheet").hidden = true;
          check(reply.error, checks[reply.error]() || (reply.error === "design" ? "ช่อนี้หมดแล้ว กรุณาเลือกช่ออื่นค่ะ" : "กรุณาตรวจสอบอีกครั้ง"));
          goTo(reply.error);
          return;
        }
        err.textContent = ERRORS[reply.error] || "ส่งข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง หากยังไม่ได้ กรุณาแจ้งแอดมินทางแชตค่ะ";
        err.hidden = false;
        return;
      }
      var words = DONE[reply.result] || DONE.received;
      $("doneTitle").textContent = DEMO ? "ทดสอบสำเร็จ (ไม่ได้บันทึก)" : words[0];
      $("doneText").textContent = words[1];
      screen("done");
      if (reply.result !== "same") tellChat(title.trim(), d, reply.result);
    }).catch(function () {
      err.textContent = "ส่งข้อมูลไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้งค่ะ";
      err.hidden = false;
    }).then(function () {
      sending = false;
      btn.disabled = false;
      btn.textContent = "ยืนยันและส่งข้อมูล";
    });
  }
  // A copy in the chat so admin sees it straight away. The tracker already has it, so a failure here does not matter.
  function tellChat(title, d, result) {
    if (DEMO || !liff.isInClient()) return;
    var text = [title + (result === "approval" ? " (รออนุมัติ)" : "")].concat(rowsOf(d).map(function (r) { return r[0] + ": " + r[1]; })).join("\n");
    liff.sendMessages([{ type: "text", text: text }]).catch(function () {});
  }

  /* ---------- talking to the tracker ---------- */
  function ask(params) {
    if (DEMO) return demo(params);
    var body = new URLSearchParams(params);
    body.set("token", liff.getAccessToken() || "");
    // Form-encoded on purpose: Apps Script cannot answer a CORS preflight.
    return fetch(CFG.SAVE_URL, { method: "POST", body: body }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }
  function demo(p) {
    var sample = {
      ok: true, name: "Demo", today: "2027-01-10", firstDay: "2027-02-12", lastDay: "2027-02-15",
      slots: ["Before 8:00", "8:00-10:00", "10:00-12:00", "12:00-14:00", "14:00-16:00", "16:00-18:00", "After 18:00"],
      designs: [{ label: "F01 | ตัวอย่างช่อ 1", name: "ตัวอย่างช่อ 1", price: 1990 }, { label: "F02 | ตัวอย่างช่อ 2", name: "ตัวอย่างช่อ 2", price: 2990 }, { label: "C01 | ตัวอย่างดอกไม้ประดิษฐ์", name: "ตัวอย่างดอกไม้ประดิษฐ์", price: 1590 }],
      orders: /[?&]orders/.test(location.search) ? [
        { form: "FORM-001", orderId: "VD27-001", matched: true, editable: true, pending: null, cancelled: false, design: "F01 | ตัวอย่างช่อ 1", date: "2027-02-14", time: "8:00-10:00", receiver: "คุณตัวอย่าง", mobile: "0812345678", address: "99/1 ถนนสุขุมวิท แขวงคลองเตย เขตคลองเตย กรุงเทพมหานคร 10110", note: "" },
        { form: "FORM-002", orderId: "", matched: false, editable: true, pending: null, cancelled: false, design: "Customized", date: "2027-02-13", time: "After 18:00", receiver: "คุณทดสอบ", mobile: "0898765432", address: "1 ถนนพระราม 4 แขวงสีลม เขตบางรัก กรุงเทพมหานคร 10500", note: "กุหลาบขาว 20 ดอก" }] : [],
    };
    return new Promise(function (ok) { setTimeout(function () { ok(p.action === "load" ? sample : { ok: true, result: p.form ? "changed" : "received" }); }, 250); });
  }
  function login() {
    if (DEMO) return Promise.resolve();
    return liff.init({ liffId: CFG.LIFF_ID }).then(function () {
      if (liff.isLoggedIn()) return;
      liff.login({ redirectUri: location.href });
      return new Promise(function () {}); // the page is about to reload
    });
  }
  function load() {
    screen("loading");
    return ask({ action: "load" }).then(function (reply) {
      if (!reply.ok) throw new Error(reply.error);
      data = reply;
      if (data.orders.length) showList(); else openForm(null);
    }).catch(function (e) {
      $("loading").textContent = ERRORS[e.message] || "โหลดข้อมูลไม่สำเร็จ กรุณาปิดแล้วเปิดหน้านี้ใหม่อีกครั้งค่ะ";
    });
  }

  /* ---------- start ---------- */
  $("reviewBtn").addEventListener("click", review);
  $("form").addEventListener("submit", function (e) { e.preventDefault(); review(); });
  $("sendBtn").addEventListener("click", send);
  $("editBtn").addEventListener("click", function () { $("sheet").hidden = true; });
  $("newBtn").addEventListener("click", function () { openForm(null); });
  $("backBtn").addEventListener("click", showList);
  $("doneList").addEventListener("click", load);
  $("addressChange").addEventListener("click", function () { showAddress(true); $("address").focus(); });
  $("closeBtn").addEventListener("click", function () { if (!DEMO && liff.isInClient()) liff.closeWindow(); else window.close(); });
  $("mobile").addEventListener("input", function () { $("mobile").value = pretty(digits($("mobile").value).slice(0, 10)); recheck("mobile"); });
  $("note").addEventListener("input", function () { $("noteCount").textContent = $("note").value.length; recheck("note"); });
  ["receiver", "address"].forEach(function (id) { $(id).addEventListener("input", function () { recheck(id); }); });
  $("province").addEventListener("change", onProvince);
  $("district").addEventListener("change", onDistrict);
  $("subdistrict").addEventListener("change", postcode);
  if (DEMO) { $("testBanner").textContent = "โหมดทดสอบ: ข้อมูลที่กรอกจะไม่ถูกบันทึก"; $("testBanner").hidden = false; }

  Promise.all([
    fetch("thai_address.json").then(function (r) { if (!r.ok) throw new Error("areas"); return r.json(); }),
    login(),
  ]).then(function (res) {
    areas = res[0];
    fill($("province"), [BANGKOK].concat(Object.keys(areas).sort(byThai).filter(function (p) { return p !== BANGKOK; })), "เลือกจังหวัด");
    setupSearch();
    return load();
  }).catch(function () {
    $("loading").textContent = "โหลดข้อมูลไม่สำเร็จ กรุณาปิดแล้วเปิดหน้านี้ใหม่อีกครั้งค่ะ";
  });
})();
