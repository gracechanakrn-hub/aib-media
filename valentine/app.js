/* All in Bloom, Valentine 2027 order page. Settings live in config.js; everything else comes from the tracker.
   ?order=CODE opens one order, ?admin opens the admin page. */
(function () {
  "use strict";

  var CFG = window.AIB_CONFIG || {};
  var DEMO = !CFG.LIFF_ID || !CFG.SAVE_URL;
  var CUSTOM = "Customized", PICKUP = "Pickup", MESSENGER = "Messenger";
  var BANGKOK = "กรุงเทพมหานคร";
  var DAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
  var MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  var SLOT_TH = { "Before 8:00": "ก่อน 8:00", "After 18:00": "หลัง 18:00" };
  var FLOWER = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="8" cy="3.6" r="2.7"/><circle cx="12.2" cy="6.6" r="2.7"/><circle cx="10.6" cy="11.5" r="2.7"/><circle cx="5.4" cy="11.5" r="2.7"/><circle cx="3.8" cy="6.6" r="2.7"/><circle cx="8" cy="8" r="1.5" fill="#6B4E4F"/></svg>';

  var $ = function (id) { return document.getElementById(id); };
  var data = null;      // what the tracker sent for this customer
  var office = null;    // what the tracker sent for admin
  var areas = null;     // province > district > sub-district
  var flatAreas = null;
  var order = null;     // the order on screen
  var pick = {};        // method, date, time; on the admin page customer, design
  var newAddress = true;
  var image = "";       // the chosen photo, as base64 JPEG
  var requestId = "";
  var sending = false;
  var photos = {};      // customized bouquet pictures already fetched

  /* ---------- small helpers ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function button(cls, text, onClick) {
    var b = el("button", cls, text);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }
  function parts(iso) { return iso.split("-").map(Number); }
  function weekday(iso) { var p = parts(iso); return DAYS[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()]; }
  function thaiDate(iso) { var p = parts(iso); return "วัน" + weekday(iso) + "ที่ " + p[2] + " " + MONTHS[p[1] - 1] + " " + (p[0] + 543); }
  function slotText(s) { return SLOT_TH[s] || s.replace("-", " – "); }
  function baht(n) { return "฿" + Number(n || 0).toLocaleString("en-US"); }
  function designName(label) {
    if (label === CUSTOM) return "ช่อออกแบบพิเศษ";
    var cut = label.indexOf(" | ");
    return cut < 0 ? label : label.slice(cut + 3);
  }
  function days() {
    var out = [], p = parts(data.firstDay);
    for (var i = 0; i < 10; i++) {
      var iso = new Date(Date.UTC(p[0], p[1] - 1, p[2] + i)).toISOString().slice(0, 10);
      if (iso > data.lastDay) break;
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
  function newRequest() { requestId = Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  function rows(list) {
    var dl = el("dl", "rows");
    list.forEach(function (r) {
      var div = el("div", r[2] || "");
      div.appendChild(el("dt", "", r[0]));
      div.appendChild(el("dd", "", r[1]));
      dl.appendChild(div);
    });
    return dl;
  }
  function screen(name) {
    ["loading", "list", "order", "form", "admin"].forEach(function (id) { $(id).hidden = id !== name; });
    $("bar").hidden = name !== "form" && name !== "admin";
    window.scrollTo(0, 0);
  }

  /* ---------- checks: "" when fine, otherwise the message ---------- */
  function messenger() { return pick.method === MESSENGER; }
  function typing() { return messenger() && newAddress; }
  var checks = {
    method: function () { return pick.method ? "" : "กรุณาเลือกวิธีรับดอกไม้"; },
    date: function () {
      if (!pick.date) return "กรุณาเลือกวันที่";
      return pick.date > data.today ? "" : "วันนี้ปิดรับแล้ว กรุณาเลือกวันอื่นหรือแจ้งแอดมินทางแชต";
    },
    time: function () { return pick.time ? "" : "กรุณาเลือกช่วงเวลา"; },
    receiver: function () { return $("receiver").value.trim().length >= 2 ? "" : "กรุณากรอกชื่อ"; },
    mobile: function () {
      var d = digits($("mobile").value);
      if (!d) return "กรุณากรอกเบอร์มือถือ";
      if (d.length !== 10) return "เบอร์มือถือต้องมี 10 หลัก (ตอนนี้ " + d.length + " หลัก)";
      return /^0[689]\d{8}$/.test(d) ? "" : "เบอร์มือถือต้องขึ้นต้นด้วย 06, 08 หรือ 09";
    },
    address: function () { return !typing() || $("address").value.trim().length >= 5 ? "" : "กรุณากรอกที่อยู่ให้ละเอียด เช่น บ้านเลขที่ ซอย ถนน"; },
    province: function () { return !typing() || $("province").value ? "" : "กรุณาเลือกจังหวัด"; },
    district: function () {
      if (!typing()) return "";
      if (!$("district").value) return "กรุณาเลือก" + words().district;
      return areaFee() == null ? "พื้นที่นี้อยู่นอกเขตจัดส่งปกติ กรุณาแจ้งแอดมินทางแชตค่ะ" : "";
    },
    subdistrict: function () { return !typing() || $("subdistrict").value ? "" : "กรุณาเลือก" + words().sub; },
    note: function () { return ""; },
    customer: function () { return pick.customer || pick.byHand ? "" : "กรุณาเลือกลูกค้า"; },
    design: function () { return pick.design ? "" : "กรุณาเลือกช่อดอกไม้"; },
    photo: function () { return pick.design !== CUSTOM || image ? "" : "กรุณาแนบรูปช่อดอกไม้"; },
    fee: function () { return Number($("fee").value.replace(/,/g, "")) > 0 ? "" : "กรุณากรอกราคาเป็นตัวเลข"; },
  };
  var ORDER_FIELDS = ["method", "date", "time", "receiver", "mobile", "address", "province", "district", "subdistrict"];
  var ADMIN_FIELDS = ["customer", "design", "photo", "fee"];
  function field(name) { return document.querySelector('[data-field="' + name + '"]'); }
  function check(name, message) {
    var msg = message || checks[name](), f = field(name);
    f.classList.toggle("invalid", !!msg);
    f.querySelector(".error").textContent = msg;
    return !msg;
  }
  function recheck(name) { if (field(name).classList.contains("invalid")) check(name); }
  function goTo(name) { field(name).scrollIntoView({ block: "center", behavior: "smooth" }); }
  function firstBad(names) {
    var bad = names.filter(function (n) { return !check(n); })[0];
    if (bad) goTo(bad);
    return bad;
  }

  /* ---------- choices and photos ---------- */
  function press(wrap, chosen) {
    Array.prototype.forEach.call(wrap.querySelectorAll("[aria-pressed]"), function (c) { c.setAttribute("aria-pressed", String(c === chosen)); });
  }
  function chips(wrapId, name, options, label, closed, after) {
    var wrap = $(wrapId);
    wrap.innerHTML = "";
    options.forEach(function (value) {
      var b = button("chip", label(value), function () {
        pick[name] = value;
        press(wrap, b);
        check(name);
        if (after) after();
      });
      b.disabled = !!closed && closed(value);
      b.setAttribute("aria-pressed", String(pick[name] === value));
      wrap.appendChild(b);
    });
  }
  function picture(src) {
    var pic = el("div", "pic");
    pic.innerHTML = FLOWER;
    if (src) showPicture(pic, src);
    return pic;
  }
  function showPicture(pic, src) {
    var img = el("img");
    img.alt = "";
    img.onerror = function () { img.remove(); };
    img.src = src;
    pic.appendChild(img);
  }
  function bouquet(o, big) {
    var box = el("div", "bouquet" + (big && (o.photo || o.hasPhoto) ? " big" : "")), pic = picture(o.photo), text = el("div");
    text.appendChild(el("b", "", designName(o.design)));
    if (o.description) text.appendChild(el("p", "", o.description));
    text.appendChild(el("p", "", baht(o.bouquetFee)));
    box.appendChild(pic);
    box.appendChild(text);
    if (o.hasPhoto) {
      if (!photos[o.form]) photos[o.form] = ask({ action: "photo", form: o.form }).then(function (r) { return r.ok ? "data:image/jpeg;base64," + r.photo : ""; });
      photos[o.form].then(function (src) { if (src) showPicture(pic, src); }, function () { delete photos[o.form]; });
    }
    return box;
  }
  // Shrinks the photo on the phone first, so it sends quickly and always arrives as a JPEG.
  function shrink(file) {
    return new Promise(function (ok, fail) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = el("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        var g = c.getContext("2d");
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = function () { URL.revokeObjectURL(url); fail(new Error("photo")); };
      img.src = url;
    });
  }
  function uploader(box, prompt, done) {
    image = "";
    box.innerHTML = "";
    var show = el("span", "", prompt), input = el("input");
    input.type = "file";
    input.accept = "image/*";
    input.setAttribute("aria-label", prompt);
    input.addEventListener("change", function () {
      if (!input.files[0]) return;
      shrink(input.files[0]).then(function (src) {
        image = src.split(",")[1];
        show.innerHTML = "";
        var img = el("img");
        img.alt = "รูปที่เลือก";
        img.src = src;
        show.appendChild(img);
        done("");
      }, function () { done("เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปอื่น"); });
    });
    box.appendChild(show);
    box.appendChild(input);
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
    if (d) { check("district"); showFees(); }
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
  function areaFee() {
    var p = $("province").value, fee = data.fees[p + "|" + $("district").value];
    return fee == null ? data.fees[p + "|"] : fee;
  }
  function showAddress(fresh) {
    newAddress = fresh;
    $("addressNow").hidden = fresh;
    $("addressFields").hidden = !fresh;
  }

  /* ---------- delivery details ---------- */
  // What is on the customer's screen: a change that is still waiting, or the saved details.
  function shown(o) { return Object.assign({}, o, o.pending || {}); }
  function deliveryFee() {
    if (!pick.method) return null;
    if (!messenger()) return 0;
    if (!newAddress) return shown(order).deliveryFee;
    if (!$("district").value) return null;
    var fee = areaFee();
    return fee == null ? null : fee;
  }
  function showFees() {
    var fee = deliveryFee(), list = [["ราคาช่อ", baht(order.bouquetFee), "money"], ["ค่าจัดส่ง", fee == null ? "เลือกพื้นที่เพื่อดูราคา" : fee ? baht(fee) : "ฟรี", "money"]];
    list.push(["รวม", fee == null ? "-" : baht(order.bouquetFee + fee), "money sum"]);
    if (order.stage === "confirmed" && fee != null && fee !== order.deliveryFee) {
      list.push(fee > order.deliveryFee ? ["ชำระเพิ่ม", baht(fee - order.deliveryFee), "money"] : ["คืนเงิน", baht(order.deliveryFee - fee) + "\nแอดมินจะติดต่อทางแชต", "money"]);
    }
    $("fees").replaceWith(Object.assign(rows(list), { id: "fees" }));
  }
  function methodWords() {
    var pickup = pick.method === PICKUP;
    $("dropoff").hidden = !messenger();
    $("pickupInfo").hidden = !pickup;
    $("pickupInfo").textContent = data.pickup || "แอดมินจะยืนยันสถานที่และเวลารับดอกไม้ในแชตค่ะ";
    $("dateWord").textContent = pickup ? "วันที่มารับ" : "วันที่จัดส่ง";
    $("receiverWord").textContent = pickup ? "ชื่อผู้มารับ" : "ชื่อผู้รับ";
    showFees();
  }
  function openForm(o) {
    order = o;
    newRequest();
    var v = shown(o);
    pick = { method: v.method, date: v.date, time: data.slots.indexOf(v.time) < 0 ? "" : v.time };
    $("receiver").value = v.receiver;
    $("mobile").value = pretty(v.mobile);
    $("note").value = v.note;
    $("noteCount").textContent = v.note.length;
    $("address").value = "";
    $("addressText").textContent = v.address;
    setArea("", "", "");
    showAddress(v.method !== MESSENGER || !v.address);
    ORDER_FIELDS.forEach(function (n) { field(n).classList.remove("invalid"); });
    $("formError").hidden = true;
    $("formBouquet").innerHTML = "";
    $("formBouquet").appendChild(bouquet(o, o.stage === "details"));
    chips("methodChips", "method", [MESSENGER, PICKUP], function (m) { return m === PICKUP ? "รับเองที่ร้าน" : "ส่งแมสเซนเจอร์"; }, null, methodWords);
    chips("dateChips", "date", days(), function (d) { return weekday(d) + " " + parts(d)[2] + " ก.พ."; }, function (d) { return d <= data.today; });
    chips("timeChips", "time", data.slots, slotText);
    methodWords();
    $("backBtn").hidden = o.stage === "details" && data.orders.length < 2;
    $("mainBtn").textContent = o.stage === "confirmed" ? "บันทึกการแก้ไข" : "ไปที่การชำระเงิน";
    screen("form");
  }
  function saveDetails() {
    if (firstBad(ORDER_FIELDS)) return;
    var was = order.stage;
    send($("mainBtn"), $("formError"), {
      action: "details", form: order.form, method: pick.method, date: pick.date, time: pick.time, receiver: $("receiver").value.trim(),
      mobile: digits($("mobile").value), note: $("note").value.trim(), sameAddress: messenger() && !newAddress ? "yes" : "no",
      address: $("address").value.trim(), province: $("province").value, district: $("district").value, subdistrict: $("subdistrict").value, postcode: postcode(),
    }, function (r) {
      var say = {
        extra: ["กรุณาชำระส่วนต่าง " + baht(r.extra), "ที่อยู่ใหม่จะมีผลเมื่อแอดมินตรวจสลิปแล้วค่ะ"],
        changed: ["แก้ไขเรียบร้อยแล้วค่ะ", r.refund ? "แอดมินจะคืนเงิน " + baht(r.refund) + " และติดต่อทางแชต" : ""],
        approval: ["ส่งคำขอแก้ไขแล้วค่ะ", "ร้านเริ่มเตรียมดอกไม้ของวันนั้นแล้ว แอดมินจะตรวจสอบก่อน ระหว่างนี้ยังใช้ข้อมูลเดิมค่ะ"],
        same: ["ข้อมูลเหมือนเดิมค่ะ", ""],
      }[r.result];
      return reload(order.form, say).then(function () {
        if (was === "confirmed" && r.result !== "same") tellChat("แก้ไขออเดอร์ " + order.orderId + { extra: " (รอชำระส่วนต่าง)", approval: " (รออนุมัติ)" }[r.result], shown(order));
      });
    });
  }

  /* ---------- one order: summary, payment, confirmation ---------- */
  function statusOf(o) {
    if (o.stage === "confirmed" && o.pending) return { pay: "รอชำระส่วนต่าง", checking: "กำลังตรวจสลิป", approval: "รออนุมัติการแก้ไข" }[o.pending.stage];
    return { details: "รอข้อมูลจัดส่ง", pay: "รอชำระเงิน", rejected: "สลิปไม่ผ่าน", checking: "กำลังตรวจสลิป", confirmed: "ยืนยันแล้ว", cancelled: "ยกเลิกแล้ว" }[o.stage];
  }
  function detailRows(o) {
    var pickup = o.method === PICKUP;
    var list = [[pickup ? "วันที่มารับ" : "วันที่จัดส่ง", thaiDate(o.date)], ["ช่วงเวลา", slotText(o.time)], [pickup ? "ผู้มารับ" : "ผู้รับ", o.receiver + "\n" + pretty(o.mobile)],
      ["การจัดส่ง", pickup ? "รับเองที่ร้าน\n" + (data.pickup || "แอดมินจะยืนยันสถานที่รับในแชตค่ะ") : o.address]];
    if (o.note) list.push(["หมายเหตุ", o.note]);
    return list;
  }
  function feeRows(o) {
    return [["ราคาช่อ", baht(o.bouquetFee), "money"], ["ค่าจัดส่ง", o.deliveryFee ? baht(o.deliveryFee) : "ฟรี", "money"], ["รวม", baht(o.bouquetFee + o.deliveryFee), "money sum"]];
  }
  function section(title) {
    var s = el("section", "card");
    s.appendChild(el("h2", "", title));
    return s;
  }
  function notice(box, title, text) {
    var n = el("div", "notice");
    n.setAttribute("role", "status");
    n.appendChild(el("b", "", title));
    if (text) n.appendChild(el("span", "", text));
    box.appendChild(n);
  }
  function showOrder(o, say) {
    order = o;
    if (o.stage === "details" && o.editable) { openForm(o); return; }
    newRequest();
    var page = $("order"), part, top;
    page.innerHTML = "";
    if (data.orders.length > 1) page.appendChild(button("link", "‹ ออเดอร์ทั้งหมด", showList));
    if (say) notice(page, say[0], say[1]);
    else if (o.stage === "checking") notice(page, "ได้รับสลิปแล้วค่ะ", "เมื่อแอดมินตรวจเสร็จ คุณจะได้รับเลขที่ออเดอร์ทาง LINE");
    else if (o.stage === "rejected") notice(page, "สลิปยังไม่ผ่านการตรวจสอบ", "กรุณาแนบสลิปใหม่ หรือสอบถามแอดมินทางแชตค่ะ");

    part = section(o.orderId ? "Order " + o.orderId : "Order");
    top = el("p", "");
    top.style.margin = "0 0 16px";
    top.appendChild(el("span", "status" + (o.stage === "confirmed" && !o.pending ? " ok" : ""), statusOf(o)));
    part.appendChild(top);
    part.appendChild(bouquet(o, false));
    page.appendChild(part);
    if (o.date) {
      part = section(o.method === PICKUP ? "Pickup" : "Delivery");
      part.appendChild(rows(detailRows(o)));
      page.appendChild(part);
      part = section("Summary");
      part.appendChild(rows(feeRows(o)));
      page.appendChild(part);
    }
    if (o.pending) {
      part = section("Change");
      part.appendChild(rows(detailRows(shown(o))));
      page.appendChild(part);
    }
    if (o.canPay) page.appendChild(payment(o.pending ? o.pending.extra : o.total, !!o.pending));
    var stack = el("div", "stack");
    if (o.editable) stack.appendChild(button("btn ghost", "แก้ไขข้อมูลจัดส่ง", function () { openForm(o); }));
    else if (o.stage === "confirmed") stack.appendChild(el("p", "hint", o.locked ? "แก้ไขได้อีกครั้งหลังแอดมินตรวจสลิปค่ะ" : "หากต้องการแก้ไข กรุณาแจ้งแอดมินทางแชตค่ะ"));
    if (!DEMO && liff.isInClient()) stack.appendChild(button("btn ghost", "กลับไปที่แชต", function () { liff.closeWindow(); }));
    page.appendChild(stack);
    screen("order");
  }
  function payment(amount, extra) {
    var part = section("Payment"), bank = el("div", "box"), f = el("div", "field"), err = el("div", "error"), box = el("label", "upload"), fail = el("p", "page-error"), go;
    bank.style.margin = "0 0 18px";
    bank.appendChild(el("h3", "", (extra ? "ชำระส่วนต่าง " : "ยอดโอน ") + baht(amount)));
    bank.appendChild(el("p", "", data.payment || "แอดมินจะแจ้งเลขบัญชีในแชตค่ะ"));
    part.appendChild(bank);
    f.appendChild(el("div", "label", "สลิปโอนเงิน"));
    f.appendChild(box);
    f.appendChild(err);
    part.appendChild(f);
    function mark(msg) { f.classList.toggle("invalid", !!msg); err.textContent = msg; }
    uploader(box, "แตะเพื่อเลือกรูปสลิป", mark);
    fail.hidden = true;
    fail.setAttribute("role", "alert");
    part.appendChild(fail);
    go = button("btn", "ส่งสลิป", function () {
      if (!image) { mark("กรุณาแนบสลิปโอนเงิน"); return; }
      send(go, fail, { action: "slip", form: order.form, photo: image }, function () {
        return reload(order.form).then(function () { tellChat("ส่งสลิป " + baht(amount) + " แล้ว" + (extra ? " (ส่วนต่าง " + order.orderId + ")" : ""), shown(order)); });
      });
    });
    part.appendChild(go);
    return part;
  }
  function showList() {
    var wrap = $("orders");
    wrap.innerHTML = "";
    if (!data.orders.length) notice(wrap, "ยังไม่มีออเดอร์", "ทักแอดมินในแชตเพื่อเลือกช่อดอกไม้ก่อนนะคะ");
    data.orders.slice().reverse().forEach(function (o) {
      var box = el("div", "order"), top = el("div", "top");
      top.appendChild(el("b", "", o.orderId || designName(o.design)));
      top.appendChild(el("span", "status" + (o.stage === "confirmed" && !o.pending ? " ok" : ""), statusOf(o)));
      box.appendChild(top);
      if (o.orderId) box.appendChild(el("p", "", designName(o.design)));
      if (o.date) box.appendChild(el("p", "soft", thaiDate(o.date) + " · " + slotText(o.time)));
      box.appendChild(el("p", "soft", baht(o.total)));
      box.appendChild(button("btn ghost", o.stage === "details" ? "กรอกข้อมูลจัดส่ง" : o.canPay ? "ชำระเงิน" : "ดูออเดอร์", function () { showOrder(o); }));
      wrap.appendChild(box);
    });
    screen("list");
  }

  /* ---------- the admin page ---------- */
  function showPeople() {
    var q = $("person").value.trim().toLowerCase(), wrap = $("people");
    wrap.innerHTML = "";
    var found = office.customers.filter(function (c) { return c.name.toLowerCase().indexOf(q) >= 0; }).slice(0, 30);
    function add(title, small, on, choose) {
      var b = button("", "", function () { choose(); press(wrap, b); check("customer"); });
      b.appendChild(el("span", "", title));
      b.appendChild(el("small", "", small));
      b.setAttribute("aria-pressed", String(on));
      wrap.appendChild(b);
    }
    found.forEach(function (c) {
      add(c.name, c.last.slice(5), pick.customer === c.id, function () { pick.customer = c.id; pick.byHand = ""; });
    });
    if (q) {
      var name = $("person").value.trim();
      add("ใช้ชื่อ “" + name + "”", "ส่งลิงก์เอง", pick.byHand === name, function () { pick.customer = ""; pick.byHand = name; });
    } else if (!found.length) wrap.appendChild(el("p", "", "ยังไม่มีลูกค้าในชีต"));
  }
  function showDesigns() {
    var wrap = $("designs");
    wrap.innerHTML = "";
    office.designs.concat([{ label: CUSTOM, name: "ออกแบบเอง", sub: "แนบรูปและใส่ราคา" }]).forEach(function (d) {
      var b = button("design", "", function () {
        pick.design = d.label;
        press(wrap, b);
        $("customFields").hidden = d.label !== CUSTOM;
        $("fee").value = d.price || "";
        check("design");
        recheck("fee");
      });
      var text = el("div", "text", d.name), sub = d.sub || (d.price ? baht(d.price) : "");
      if (sub) text.appendChild(el("small", "", sub));
      b.appendChild(picture(d.photo));
      b.appendChild(text);
      b.setAttribute("aria-pressed", "false");
      wrap.appendChild(b);
    });
  }
  function messageText(m) {
    if (/ ?sent$/.test(m) && !/not sent/.test(m)) return "ส่งข้อความใน LINE แล้ว";
    if (/limit/.test(m)) return "ยังไม่ได้ส่งใน LINE: โควตาข้อความเดือนนี้หมด กรุณาคัดลอกลิงก์ส่งเอง";
    if (/copy the link/.test(m)) return "คัดลอกลิงก์แล้วส่งให้ลูกค้าเอง";
    return m ? "ยังไม่ได้ส่งใน LINE กรุณาคัดลอกลิงก์ส่งเอง (" + m.replace(/^.*not sent: /, "") + ")" : "";
  }
  function copyButton(link) {
    var b = button("", "คัดลอกลิงก์", function () {
      navigator.clipboard.writeText(link).then(function () { b.textContent = "คัดลอกแล้ว"; }, function () { window.prompt("คัดลอกลิงก์นี้", link); });
    });
    return b;
  }
  function clearAdmin() {
    pick = {};
    newRequest();
    ["person", "fee", "description"].forEach(function (id) { $(id).value = ""; });
    $("customFields").hidden = true;
    uploader($("photoBox"), "แตะเพื่อเลือกรูป", function (msg) { if (msg) check("photo", msg); else recheck("photo"); });
    showPeople();
    showDesigns();
  }
  function adminTab(recent) {
    $("tabNew").setAttribute("aria-pressed", String(!recent));
    $("tabRecent").setAttribute("aria-pressed", String(recent));
    $("adminNew").hidden = recent;
    $("adminRecent").hidden = !recent;
    screen("admin");
    $("bar").hidden = recent;
    $("mainBtn").textContent = "ส่งให้ลูกค้ายืนยัน";
    if (recent) showRecent();
  }
  function showRecent() {
    var wrap = $("adminRecent");
    wrap.innerHTML = "";
    if (!office.orders.length) notice(wrap, "ยังไม่มีออเดอร์", "");
    office.orders.forEach(function (o) {
      var box = el("div", "order"), top = el("div", "top"), mini = el("div", "mini"), note = el("p", "soft", messageText(o.message));
      top.appendChild(el("b", "", (o.orderId ? o.orderId + " · " : "") + o.customer));
      top.appendChild(el("span", "status" + (o.stage === "confirmed" && !o.pending ? " ok" : ""), statusOf(o)));
      box.appendChild(top);
      box.appendChild(el("p", "", designName(o.design) + " · " + baht(o.total)));
      if (o.date) box.appendChild(el("p", "soft", thaiDate(o.date) + " · " + slotText(o.time)));
      box.appendChild(note);
      mini.appendChild(copyButton(o.link));
      mini.appendChild(button("", "ส่งข้อความอีกครั้ง", function (e) {
        var b = e.target;
        newRequest();
        send(b, note, { action: "resend", form: o.form }, function (r) { o.message = r.message; note.textContent = messageText(r.message); });
      }));
      mini.appendChild(button("", "เปิดออเดอร์", function () { location.search = "?order=" + o.link.split("order=")[1]; }));
      box.appendChild(mini);
      wrap.appendChild(box);
    });
  }
  function saveQuote() {
    if (firstBad(ADMIN_FIELDS)) return;
    send($("mainBtn"), $("adminError"), {
      action: "quote", customer: pick.customer || "", name: pick.byHand || "", design: pick.design, fee: $("fee").value.replace(/,/g, ""),
      photo: pick.design === CUSTOM ? image : "", description: pick.design === CUSTOM ? $("description").value.trim() : "",
    }, function (r) {
      return ask({ action: "admin" }).then(function (a) { if (a.ok) office = a; }, function () {}).then(function () {
        var made = $("made"), mini = el("div", "mini");
        clearAdmin();
        made.innerHTML = "";
        notice(made, "สร้างออเดอร์แล้ว", messageText(r.message));
        mini.appendChild(copyButton(r.link));
        made.appendChild(mini);
        window.scrollTo(0, 0);
      });
    });
  }

  /* ---------- sending ---------- */
  var ERRORS = {
    closed: "ออเดอร์นี้แก้ไขในหน้านี้ไม่ได้แล้ว กรุณาแจ้งแอดมินทางแชตค่ะ",
    login: "หมดเวลาเชื่อมต่อกับ LINE กรุณาปิดแล้วเปิดหน้านี้ใหม่ค่ะ",
    form: "ไม่พบออเดอร์นี้ในบัญชี LINE ของคุณ กรุณาแจ้งแอดมินทางแชตค่ะ",
    photo: "เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปอื่น",
    admin: "ส่งคำขอใช้งานหน้าแอดมินแล้ว\nเปิดชีต Form Settings แล้วเปลี่ยนช่อง Allowed ของชื่อคุณเป็น Yes จากนั้นเปิดหน้านี้ใหม่",
  };
  function send(btn, err, params, done) {
    if (sending) return;
    var label = btn.textContent;
    sending = true;
    btn.disabled = true;
    btn.textContent = "กำลังส่ง…";
    err.hidden = true;
    params.request = requestId;
    ask(params).then(function (r) {
      var name = r.error === "area" ? "district" : r.error;
      if (r.ok) return done(r);
      if (checks[name] && field(name) && field(name).offsetParent) {
        check(name, checks[name]() || "กรุณาตรวจสอบอีกครั้ง");
        goTo(name);
        return;
      }
      err.textContent = ERRORS[r.error] || "ส่งข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง หากยังไม่ได้ กรุณาแจ้งแอดมินทางแชตค่ะ";
      err.hidden = false;
    }).catch(function () {
      err.textContent = "ส่งข้อมูลไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้งค่ะ";
      err.hidden = false;
    }).then(function () {
      sending = false;
      btn.disabled = false;
      if (btn.textContent === "กำลังส่ง…") btn.textContent = label;
    });
  }
  function ask(params) {
    if (DEMO) return window.AIB_DEMO(params);
    var body = new URLSearchParams(params);
    body.set("token", liff.getAccessToken() || "");
    // Form-encoded on purpose: Apps Script cannot answer a CORS preflight.
    return fetch(CFG.SAVE_URL, { method: "POST", body: body }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }
  // A line in the chat, sent as the customer, so admin notices. It costs no message quota, and the tracker already has everything.
  function tellChat(title, o) {
    if (DEMO || data.admin || !liff.isInClient()) return;
    var text = [title].concat([["ช่อดอกไม้", designName(o.design)]].concat(detailRows(o)).map(function (r) { return r[0] + ": " + r[1].replace(/\n/g, " "); })).join("\n");
    liff.sendMessages([{ type: "text", text: text }]).catch(function () {});
  }
  function reload(form, say) {
    return ask({ action: "load", order: query("order") }).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      data = r;
      showOrder(data.orders.filter(function (o) { return o.form === form; })[0], say);
    });
  }
  function query(name) { return new URLSearchParams(location.search).get(name) || ""; }
  function load() {
    screen("loading");
    var admin = new URLSearchParams(location.search).has("admin");
    return ask(admin ? { action: "admin" } : { action: "load", order: query("order") }).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      if (admin) { $("intro").textContent = "หน้าสำหรับแอดมิน"; office = r; clearAdmin(); adminTab(false); return; }
      data = r;
      var focus = data.orders.filter(function (o) { return o.form === data.focus; })[0] || (data.orders.length === 1 ? data.orders[0] : null);
      if (focus) showOrder(focus); else showList();
    });
  }
  function login() {
    if (DEMO) {
      return new Promise(function (ok, fail) {
        var s = el("script");
        s.src = "demo.js";
        s.onload = ok;
        s.onerror = fail;
        document.head.appendChild(s);
      });
    }
    return liff.init({ liffId: CFG.LIFF_ID }).then(function () {
      if (liff.isLoggedIn()) return;
      liff.login({ redirectUri: location.href });
      return new Promise(function () {}); // the page is about to reload
    });
  }

  /* ---------- start ---------- */
  $("mainBtn").addEventListener("click", function () { if ($("admin").hidden) saveDetails(); else saveQuote(); });
  $("form").addEventListener("submit", function (e) { e.preventDefault(); saveDetails(); });
  $("admin").addEventListener("submit", function (e) { e.preventDefault(); });
  $("backBtn").addEventListener("click", function () { if (order.stage === "details") showList(); else showOrder(order); });
  $("addressChange").addEventListener("click", function () { showAddress(true); showFees(); $("address").focus(); });
  $("tabNew").addEventListener("click", function () { adminTab(false); });
  $("tabRecent").addEventListener("click", function () { adminTab(true); });
  $("person").addEventListener("input", function () { pick.customer = ""; pick.byHand = ""; showPeople(); });
  $("fee").addEventListener("input", function () { $("fee").value = $("fee").value.replace(/[^\d.]/g, ""); recheck("fee"); });
  $("mobile").addEventListener("input", function () { $("mobile").value = pretty(digits($("mobile").value).slice(0, 10)); recheck("mobile"); });
  $("note").addEventListener("input", function () { $("noteCount").textContent = $("note").value.length; });
  ["receiver", "address"].forEach(function (id) { $(id).addEventListener("input", function () { recheck(id); }); });
  $("province").addEventListener("change", function () { onProvince(); showFees(); });
  $("district").addEventListener("change", function () { onDistrict(); check("district"); showFees(); });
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
  }).catch(function (e) {
    screen("loading");
    $("loading").style.whiteSpace = "pre-line";
    $("loading").textContent = ERRORS[e.message] || "โหลดข้อมูลไม่สำเร็จ กรุณาปิดแล้วเปิดหน้านี้ใหม่อีกครั้งค่ะ";
  });
})();
