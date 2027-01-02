/* Sample data for trying the page while config.js is empty. Nothing leaves the phone. ?admin shows the admin page. */
(function () {
  var fees = { "นนทบุรี|": 500, "ปทุมธานี|": 500, "สมุทรปราการ|": 500, "สมุทรสาคร|": 500, "นครปฐม|": 500, "กรุงเทพมหานคร|": 400 };
  "พระนคร ป้อมปราบศัตรูพ่าย สัมพันธวงศ์ ปทุมวัน บางรัก สาทร ยานนาวา บางคอแหลม ราชเทวี พญาไท ดุสิต ดินแดง ห้วยขวาง วัฒนา คลองเตย จตุจักร".split(" ")
    .forEach(function (d) { fees["กรุงเทพมหานคร|" + d] = 300; });
  var designs = [{ label: "F01 | ตัวอย่างช่อ 1", name: "ตัวอย่างช่อ 1", price: 1990, photo: "" }, { label: "F02 | ตัวอย่างช่อ 2", name: "ตัวอย่างช่อ 2", price: 2990, photo: "" }];
  function blank(form, design, fee, customer) {
    return { form: form, orderId: "", stage: "details", customer: customer || "คุณตัวอย่าง", design: design, description: "", photo: "", hasPhoto: false, bouquetFee: fee, deliveryFee: 0, total: fee,
      method: "", date: "", time: "", receiver: "", mobile: "", address: "", note: "", pending: null, editable: true, canPay: false, link: "https://example.com/?order=" + form, message: "Order sent" };
  }
  var orders = [blank("DEMO-1", "F01 | ตัวอย่างช่อ 1", 1990)];
  function save(o, p) {
    var fee = p.method === "Pickup" ? 0 : p.sameAddress === "yes" ? o.deliveryFee : fees[p.province + "|" + p.district] || fees[p.province + "|"];
    var next = { method: p.method, date: p.date, time: p.time, receiver: p.receiver, mobile: p.mobile, note: p.note, deliveryFee: fee,
      address: p.method === "Pickup" ? "" : p.sameAddress === "yes" ? o.address : p.address + " " + p.subdistrict + " " + p.district + " " + p.province + " " + p.postcode };
    if (o.stage === "confirmed" && fee > o.deliveryFee) {
      o.pending = Object.assign(next, { extra: fee - o.deliveryFee, stage: "pay" });
      o.canPay = true;
      return { ok: true, result: "extra", extra: o.pending.extra };
    }
    var refund = o.stage === "confirmed" ? o.deliveryFee - fee : 0;
    Object.assign(o, next, { total: o.bouquetFee + fee, pending: null });
    if (o.stage !== "confirmed") { o.stage = "pay"; o.canPay = true; }
    return { ok: true, result: o.stage === "confirmed" ? "changed" : "pay", refund: refund };
  }
  // In the demo a slip is accepted straight away, so the whole flow can be seen.
  function pay(o) {
    if (o.pending) Object.assign(o, o.pending, { stage: "confirmed", pending: null });
    o.stage = "confirmed"; o.orderId = "VD27-001"; o.canPay = false; o.total = o.bouquetFee + o.deliveryFee;
    return { ok: true, result: "checking" };
  }
  window.AIB_DEMO = function (p) {
    var o = orders.filter(function (x) { return x.form === p.form; })[0], r = { ok: true };
    if (p.action === "load") r = { ok: true, name: "Demo", focus: "", today: "2027-01-10", firstDay: "2027-02-12", lastDay: "2027-02-15", fees: fees, payment: "ตัวอย่าง: ธนาคาร … เลขที่บัญชี …", pickup: "",
      slots: ["Before 8:00", "8:00-10:00", "10:00-12:00", "12:00-14:00", "14:00-16:00", "16:00-18:00", "After 18:00"], orders: orders };
    if (p.action === "admin") r = { ok: true, designs: designs, orders: orders.slice().reverse(), customers: [{ id: "1", name: "Nok", last: "2027-01-10 11:20" }, { id: "2", name: "คุณมายด์", last: "2027-01-09 18:02" }, { id: "3", name: "Ploy", last: "2027-01-08 09:45" }] };
    if (p.action === "details") r = save(o, p);
    if (p.action === "slip") r = pay(o);
    if (p.action === "quote") {
      orders.push(Object.assign(blank("DEMO-" + (orders.length + 1), p.design, Number(p.fee), p.name || "Nok"), { description: p.description }));
      r = { ok: true, link: "https://example.com/", message: p.customer ? "sent" : "not sent: copy the link" };
    }
    if (p.action === "resend") r = { ok: true, message: "sent" };
    return new Promise(function (ok) { setTimeout(function () { ok(JSON.parse(JSON.stringify(r))); }, 250); });
  };
})();
