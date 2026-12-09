// AzParking Otomatik Park — Scriptable script (ekran okuma sürümü)
// ------------------------------------------------------------
// Scriptable'a "Azparking" adıyla ekle. İlk açılışta plakayı ve operatörü sorar.
// Kısayollar bu scripti bir Dictionary parametresiyle çağırır:
//   {mode:"pre"}                         -> ücretsiz saat / tekrar kontrolü. action: go | skip
//   {mode:"scan", img:<base64>, w, h}     -> AzParking ekran görüntüsünde ilk ENGELLİ OLMAYAN zon kartını
//                                          bulur, Kısayol'un keseceği alanı döner. action: crop | error
//   {mode:"ocr", text}                   -> kesilen şeritten okunan metinden zon kodunu + mesafeyi çıkarır,
//                                          SMS metnini döner. action: send | far | error
//   {mode:"stop"}                        -> "stop" SMS metnini döner
//   {mode:"connected"}                   -> araba Bluetooth'u bağlandı. Açık parking varsa sor.
//                                          action: notified (kalıcı bildirim gönderildi) | none
//   {mode:"closed"}                      -> "Zaten bitirdim": SMS göndermeden kaydı kapatır
//   {mode:"status"}                      -> açık parking var mı. action: active | none
//   {mode:"reply", text}                 -> 1181'den gelen SMS'i işler. action: ok | ended | already | failed | unclear
//   {mode:"check"}                       -> başlatma SMS'ine cevap geldi mi. action: ok | failed | noreply | none
// Uygulama içinden çalıştırınca: geçmiş, 1181 cevapları, ekran görüntüsüyle test menüsü.
// ------------------------------------------------------------

const CONFIG = {
  plate: "",                        // Boş bırak: plaka ilk açılışta sorulur (Ayarlar menüsü)
  smsTemplate: "{plate}-{code}",    // 1181'e giden metin: plaka-seri no (P'siz), ör. 99AA999-11200
  codeFormat: "digits",             // "digits" -> 11200   |  "full" -> P11200  (ilk elle denemede hangisi çalışıyorsa)
  stopText: "SON",                  // 1181'in kendi mesajları "SON yazib 1181-e" diyor; Bakcell'de sahada doğrulandı (29.11)
  maxZoneDistanceM: 100,            // Mesafe bundan küçükse SMS otomatik gider (4.12: 300 → 100, ücretsiz otoparkta başlamasın)
  askZoneDistanceM: 300,            // maxZoneDistanceM..bu arası "emin değilim": SMS yok, tek dokunuşla gönderilecek bildirim
                                    // (uzun cadde zonlarında mesafe zonun tek noktasına göre olabilir). Bundan büyükse sessizce "far".
  duplicateWindowMin: 5,            // Bluetooth/CarPlay kopup tekrar bağlanırsa iki kez başlatmasın
  freeFromHour: 22,                 // 22:00–07:00 ücretsiz -> hiç çalışma
  freeToHour: 7,
  freeWeekdays: [0],                // 0 = Pazar
  // 28.11 sahada: dönüşte bağlan → kop → aynı yerde 2. parking başladı. Araba bağlandıktan sonra:
  afterConnectQuietMin: 3,          //   bu kadar dk içindeki kopma hiç park sayılmaz (Bluetooth titremesi)
  afterConnectSameZoneMin: 15,      //   bu kadar dk içinde zon son parkingle AYNIYSA SMS gönderilmez (başka zona taşıdıysan başlar)
  connectGraceMin: 3,               // Park ettikten sonra bu kadar dk içinde bağlanırsa (Bluetooth kopması) sorma
  // Yedek kural: oturum ASLA kendiliğinden kapanmış sayılmaz (AzParking açık oturumdan ertesi sabah 07:00'de
  // yine ücret alıyor). Onun yerine ücretsiz saat başlamadan ve ücretli saat yeniden başlamadan önce hatırlatma kurulur.
  reminderLeadMin: 15,              // 21:45 ve 06:45 gibi
  stopShortcutName: "Parklanmanı bitir", // Kısayol adı (4.12 Azericeye çevrildi; SON düğmeleri artık sms: kullanıyor)
  startShortcutName: "Parklanmanı başlat", // Bekçi bildirimine dokununca bu kısayol yeniden çalışır — telefondaki adla BİREBİR aynı olmalı
  // 28.11 sahada: telefon kilitliyken Kısayollar'ın "dokun ve devam et" istemi kayboluyor (Park Başlat yarıda kalıyor,
  // bağlanınca çıkan menü görülmüyor). Bu yüzden önemli her şey KALICI Scriptable bildirimi olarak gönderilir.
  watchdogMin: 2,                   // Park Başlat bu kadar dk içinde zonu okuyamazsa "başlatılamadı" bildirimi
  stopVerifyMin: 3,                 // SON sonrası 1181 bitiş SMS'i bu kadar dk içinde gelmezse "bitti mi?" bildirimi
  replyWindowMin: 10,               // 1181 cevabı bu süre içinde gelirse son işleme ait sayılır
  disabledRatio: 0.12,              // İkon kutusundaki koyu yeşil oranı bunun altındaysa = engelli simgesi
  cropX: 0.18, cropW: 0.50,         // Kart şeridinin yatay konumu (ekran genişliğine oranla)
  // 1181 cevapları ASCII yazıyor (ə→e, ş→sh, ç→ch). Hem metin hem anahtar kelimeler norm() ile karşılaştırılır.
  // Gerçek onay (27.11.2026): "99AA999 nomreli avtomobil 10524 nomreli menteqede parklanma edildi. Sessiyani
  // sonlandirmaq uchun ... SON yazib 1181-e sms gondermeyi unutmayin. ..."
  okKeywords: ["parklanma edildi", "parklanma başladı", "parklanma başladıldı", "sessiya başladı"],
  // 28.11 sahadan: parking bitince 1181 ücret SMS'i atıyor (ortası ekran görüntüsünde kesik):
  // "99AA999 nomreli avtomobilin 2026-11-28 15:34 tarixinde 10776 menteqesindeki ... balansinizdan 0.7 AZN vesait silindi. ..."
  endKeywords: ["vəsait silindi"],
  // Aynı zonda ikinci başlatmaya cevap: "Sizin 10776 nomreli menteqede 99AA999 NV aid aktiv parklanmaniz var. ..."
  alreadyKeywords: ["aktiv parklanmanız var"],
  // SON'a cevap, açık parking yokken (29.11 ▶ testi): "Parklanma tapilmadi. Parklanmani sonlandirmaq uchu..."
  notFoundKeywords: ["parklanma tapılmadı"],
  // Parking sürerken 1181'in bilgi mesajları (28.11 sahadan, tam metin):
  //  saat dolmadan ~7 dk önce: "20070 menteqesinde 99AA999 nomreli neqliyyat vasitesinin parklanma muddeti novbeti saata kechecek. ..."
  //  ücretsiz saat başlarken (22:05): "Diqqet! 99AA999 nomreli avtomobilin 20070 menteqesinde aktiv sessiyasi var. Parklanma
  //  erazisini terk ederken sessiyani sonlandirmagi unutmayin. ..."
  // İkisi de "bu zonda parking AÇIK" demek → sessiz; script bilmiyorsa (uygulamadan başlatılmış) kayda eklenir.
  activeKeywords: ["növbəti saata keçəcək", "aktiv sessiyası var"],
  stopOkKeywords: ["sonlandırıldı", "sonlandirildi", "bitdi", "başa çatdı", "dayandırıldı"],
  failKeywords: [
    "kifayət deyil", "kifayət etmir", "yetərli deyil", "çatmır", "yetersiz", "balans",
    "xəta", "səhv", "yanlış", "tapılmadı", "mövcud deyil", "uğursuz", "qəbul edilmədi", "mümkün deyil",
    "aktiv sessiya yoxdur", "yoxdur",
    "недостаточно", "ошибк", "неверн", "не найден", "не принят",
    "insufficient", "not enough", "error", "invalid", "failed", "not found",
  ],
  dataFile: "azparking-data.json",  // iCloud Drive > Scriptable klasöründe
};

// ---------- ikon analizi (WebView içinde çalışır; senin ekran görüntünle test edildi) ----------
const ICON_JS = `
function analyzeIcons(data, w, h) {
  var x0 = Math.round(0.05 * w), x1 = Math.round(0.18 * w), span = x1 - x0;
  var minH = 0.07 * w, maxH = 0.14 * w;
  function isBg(r, g, b) { return r > 200 && g > 230 && b > 210 && g - r >= 7 && g - b >= 3; }
  function isGreen(r, g, b) { return g > 80 && g - r > 55 && g - b > 25 && r < 110; }
  var runs = [], cur = null;
  for (var y = Math.round(0.45 * h); y < h; y++) {
    var nb = 0, ng = 0;
    for (var x = x0; x < x1; x++) {
      var i = (y * w + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2];
      if (isGreen(r, g, b)) ng++; else if (isBg(r, g, b)) nb++;
    }
    var on = (nb + ng) > 0.5 * span;
    if (on) {
      if (!cur) cur = { top: y, bottom: y, green: 0, total: 0 };
      cur.bottom = y; cur.green += ng; cur.total += nb + ng;
    } else if (cur) { runs.push(cur); cur = null; }
  }
  if (cur) runs.push(cur);
  var icons = [];
  for (var k = 0; k < runs.length; k++) {
    var rr = runs[k], hh = rr.bottom - rr.top + 1;
    if (hh < minH || hh > maxH || rr.green === 0) continue;
    icons.push({ top: rr.top / h, height: hh / w, ratio: rr.green / rr.total });
  }
  return icons;
}`;

async function analyzeImage(b64) {
  b64 = String(b64 || "").replace(/\s+/g, "");
  if (b64.length < 100) throw new Error("Ekran görüntüsü gelmedi");
  const mime = b64.startsWith("/9j/") ? "image/jpeg" : "image/png";
  const wv = new WebView();
  await wv.loadHTML("<html><body></body></html>");
  const js = ICON_JS + `
    var img = new Image();
    img.onload = function () {
      try {
        var c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        var ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
        var d = ctx.getImageData(0, 0, c.width, c.height).data;
        completion(JSON.stringify({ w: c.width, h: c.height, icons: analyzeIcons(d, c.width, c.height) }));
      } catch (e) { completion(JSON.stringify({ error: String(e) })); }
    };
    img.onerror = function () { completion(JSON.stringify({ error: 'Görüntü açılamadı (PNG/JPEG olmalı)' })); };
    img.src = 'data:${mime};base64,${b64}';`;
  const res = JSON.parse(await wv.evaluateJavaScript(js, true));
  if (res.error) throw new Error(res.error);
  return res;
}

// İlk tam görünen ve engelli olmayan kartı seçer
function chooseCard(icons) {
  const full = icons.filter((i) => i.height >= 0.1); // alttaki yarım kartları sayma
  for (let i = 0; i < full.length; i++) {
    if (full[i].ratio >= CONFIG.disabledRatio) return { card: full[i], index: i, skipped: i, total: full.length };
  }
  return { card: null, index: -1, skipped: full.length, total: full.length };
}

// ---------- veri ----------
const fm = FileManager.iCloud();
const dataPath = fm.joinPath(fm.documentsDirectory(), CONFIG.dataFile);

async function loadRaw() {
  const empty = { settings: {}, session: null, lastStop: null, lastConnectedAt: null, unknownSince: null, log: [], replies: [], history: [] };
  if (!fm.fileExists(dataPath)) return empty;
  if (!fm.isFileDownloaded(dataPath)) await fm.downloadFileFromiCloud(dataPath);
  try {
    const d = JSON.parse(fm.readString(dataPath));
    return {
      settings: d.settings && typeof d.settings === "object" ? d.settings : {},
      session: d.session || null,
      lastStop: d.lastStop || null,
      lastConnectedAt: d.lastConnectedAt || null,
      unknownSince: d.unknownSince || null,
      log: Array.isArray(d.log) ? d.log : [],
      replies: Array.isArray(d.replies) ? d.replies : [],
      history: Array.isArray(d.history) ? d.history : [],
    };
  } catch (e) {
    return empty;
  }
}
function save(data) { fm.writeString(dataPath, JSON.stringify(data, null, 2)); }

// Oturumu kapatır ve geçmişteki kaydına nasıl bittiğini yazar: sms | manual | 1181 (ücret SMS'i geldi)
function endSession(data, how) {
  const s = data.session;
  if (!s) return;
  const h = data.history.find((e) => e.code === s.code && Math.abs(new Date(e.at).getTime() - s.startedAt) < 60000);
  if (h) { h.endedBy = how; h.endedAt = new Date().toISOString(); }
  data.session = null;
}

async function load() { return loadRaw(); }

// Olay günlüğü: sahada ne olduğunu sonradan görmek için (uygulama içi menü → "Olay günlüğü")
function logEvent(data, text) {
  data.log.unshift({ at: new Date().toISOString(), e: text });
  data.log = data.log.slice(0, 40);
}

// ---------- hatırlatmalar (yedek kural) ----------
const REMINDER_IDS = ["azparking-before-free", "azparking-before-paid"];
const STEP = 15 * 60000;
// t'den sonra durumun (ücretsiz/ücretli) ilk değiştiği an
function nextChange(t, toFree) {
  let x = Math.ceil(t / STEP) * STEP;
  for (let i = 0; i < 4 * 24 * 8; i++, x += STEP) if (isFreeTime(new Date(x)) === toFree) return x;
  return null;
}
function reminderPlan(startedAt, now = Date.now()) {
  const lead = CONFIG.reminderLeadMin * 60000;
  const free = nextChange(startedAt, true);            // ör. 22:00 (cumartesi akşamı ise pazar boyunca ücretsiz)
  const paid = free && nextChange(free, false);         // ör. ertesi gün 07:00
  const plan = [];
  if (free && free - lead > now) plan.push({ id: REMINDER_IDS[0], at: free - lead, when: "free" });
  if (paid && paid - lead > now) plan.push({ id: REMINDER_IDS[1], at: paid - lead, when: "paid" });
  return plan;
}
// Listelerde yerel saat (eskiden ISO dilimi → UTC, Bakü'den 4 saat geri görünüyordu)
function fmtAt(iso) { const d = new Date(iso); return `${d.getDate()}.${d.getMonth() + 1} ${hhmm(d.getTime())}`; }
function hhmm(ts) { const d = new Date(ts); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; }
const ZONE_ASK_ID = "azparking-zone-ask";
const ASK_ID = "azparking-ask", WATCHDOG_ID = "azparking-start-watchdog", STOPCHECK_ID = "azparking-stop-check";
// Oturumla ilgili bütün bekleyen ve ekrandaki bildirimleri kaldırır (parking bittiğinde)
async function cancelReminders() {
  try { await Notification.removePending([...REMINDER_IDS, STOPCHECK_ID]); } catch (e) {}
  try { await Notification.removeDelivered([...REMINDER_IDS, ASK_ID, STOPCHECK_ID]); } catch (e) {}
}
// "SON gönder" düğmeleri Mesajlar'ı 1181'e SON yazılı açar → tek dokunuşla Gönder. Kısayollar zincirine güvenilmez
// (28.11 sahada: bildirimdeki düğme Parking Bitir'i çalıştırmadı, SON gitmedi).
const stopSmsURL = () => "sms:1181&body=SON";
const runShortcutURL = (name) => `shortcuts://run-shortcut?name=${encodeURIComponent(name)}`;
const closedURL = () => `scriptable:///run/${encodeURIComponent(Script.name())}?mode=closed`;
// Kalıcı bildirim. at verilmezse hemen gösterilir. actions: [[başlık, url], ...]
async function notify(id, title, body, actions = [], at = null, openURL = null) {
  try {
    const n = new Notification();
    n.identifier = id;
    n.threadIdentifier = "azparking";
    n.title = title;
    n.body = body;
    n.sound = "default";
    if (openURL) n.openURL = openURL;
    if (at) n.setTriggerDate(new Date(at));
    for (const [t, u, destructive] of actions) n.addAction(t, u, !!destructive);
    await n.schedule();
  } catch (e) {}
}
async function armWatchdog() {
  await notify(WATCHDOG_ID, "Parklanma başladılmadı",
    "Telefon kilidli olduğu üçün zona oxunmamış ola bilər. Toxun → «Parklanmanı başlat» yenidən işə düşsün.",
    [["Yenidən başlat", runShortcutURL(CONFIG.startShortcutName)]],
    Date.now() + CONFIG.watchdogMin * 60000, runShortcutURL(CONFIG.startShortcutName));
}
async function disarmWatchdog() {
  try { await Notification.removePending([WATCHDOG_ID]); } catch (e) {}
  try { await Notification.removeDelivered([WATCHDOG_ID]); } catch (e) {}
}
async function scheduleReminders(session) {
  await cancelReminders();
  const lead = CONFIG.reminderLeadMin * 60000;
  for (const r of reminderPlan(session.startedAt)) {
    await notify(r.id, "Parklanma hələ açıqdır?",
      r.when === "free"
        ? `${session.code} bitirilməyibsə, pulsuz saatlardan sonra (saat ${hhmm(nextChange(r.at + lead, false))}) yenidən ödəniş hesablanacaq.`
        : `${session.code} bitirilməyibsə, saat ${hhmm(r.at + lead)} olanda yenidən ödəniş başlayacaq!`,
      [["SON göndər", stopSmsURL(), true], ["Artıq bitirmişəm", closedURL()]],
      r.at);
  }
}

// ---------- yardımcılar ----------
function num(v) {
  if (v === undefined || v === null) return null;
  const n = parseFloat(String(v).trim().replace(",", "."));
  return isNaN(n) ? null : n;
}
function isFreeTime(now = new Date()) {
  if (CONFIG.freeWeekdays.includes(now.getDay())) return true;
  const h = now.getHours();
  return h >= CONFIG.freeFromHour || h < CONFIG.freeToHour;
}
function fmtDuration(min) {
  return min < 60 ? `${min} dəq` : `${Math.floor(min / 60)} saat ${min % 60} dəq`;
}
function minutesSince(ts) { return Math.round((Date.now() - ts) / 60000); }

// Okunan metinden "P11200" ve "407 m" çıkarır
function parseCard(text) {
  const t = String(text || "").replace(/\s+/g, " ");
  const m = t.match(/[PРR]\s?([0-9OoIl|]{5})(?![0-9])/);
  if (!m) return null;
  const digits = m[1].replace(/[Oo]/g, "0").replace(/[Il|]/g, "1");
  if (!/^\d{5}$/.test(digits)) return null;
  let distance = null;
  const after = t.slice(m.index + m[0].length);
  const d = after.match(/(\d+(?:[.,]\d+)?)\s*(km|m)\b/i);
  if (d) {
    distance = parseFloat(d[1].replace(",", "."));
    if (d[2].toLowerCase() === "km") distance *= 1000;
    distance = Math.round(distance);
  }
  return { code: "P" + digits, digits, distance };
}
function smsCode(card) { return CONFIG.codeFormat === "full" ? card.code : card.digits; }
function normPlate(p) { return String(p || "").toUpperCase().replace(/[\s\-_.]/g, ""); }
function settingsOf(data) {
  const s = (data && data.settings) || {};
  return { plate: normPlate(s.plate || CONFIG.plate), stopText: s.stopText || CONFIG.stopText, operator: s.operator || "" };
}
function buildSms(card, st) {
  return CONFIG.smsTemplate.replace("{plate}", st.plate).replace("{code}", smsCode(card));
}
const NO_PLATE = "Nömrə təyin edilməyib. Scriptable-da Azparking-i açıb Tənzimləmələr bölməsində maşın nömrəsini daxil et. Parklanma BAŞLAMADI.";

// ---------- modlar ----------
async function pre() {
  const data = await load();
  let out;
  const s = data.session;
  if (isFreeTime()) {
    out = { action: "skip", message: "Pulsuz saatdır — parklanma başladılmadı." };
  } else if (data.lastConnectedAt && Date.now() - data.lastConnectedAt < CONFIG.afterConnectQuietMin * 60000) {
    out = { action: "skip", message: `Maşın ${minutesSince(data.lastConnectedAt)} dəq əvvəl qoşuldu — bu ayrılma park sayılmadı.` };
  } else if (s && s.active && Date.now() - s.startedAt < CONFIG.duplicateWindowMin * 60000) {
    out = { action: "skip", message: "Parklanma bir az əvvəl artıq başladılıb." };
  } else {
    out = { action: "go", message: "" };
  }
  // Başlatma denendi ama zon okunana kadar parkingin durumu BİLİNMİYOR (kilitli telefonda yarıda kalırsa
  // kullanıcı uygulamadan elle başlatabilir) → arabaya dönünce yine sorulur (30.11 kullanıcı isteği).
  if (out.action === "go") data.unknownSince = Date.now();
  logEvent(data, out.action === "go" ? "Bluetooth ayrıldı → başlatma cəhdi" : `Bluetooth ayrıldı → buraxıldı: ${out.message}`);
  save(data);
  if (out.action === "go") await armWatchdog();
  return out;
}

async function scan(p) {
  const W = num(p.w), H = num(p.h);
  if (!W || !H) return { action: "error", message: "Ekran şəklinin ölçüsü gəlmədi (w/h)." };
  let res;
  try { res = await analyzeImage(p.img); }
  catch (e) { return { action: "error", message: `Ekran oxunmadı: ${e.message}` }; }
  const pick = chooseCard(res.icons);
  if (pick.total === 0) {
    return {
      action: "error",
      message: "AzParking-də zona siyahısı görünmədi (telefon kilidli ola bilər və ya tətbiq gec açıldı). Parklanma BAŞLAMADI — Back Tap ilə yenidən yoxla.",
    };
  }
  if (!pick.card) {
    return { action: "error", message: "Görünən zonaların hamısı əlillər üçündür. Parklanma BAŞLAMADI — tətbiqdən əllə seç." };
  }
  return {
    action: "crop",
    x: Math.round(CONFIG.cropX * W),
    y: Math.round(pick.card.top * H),
    cw: Math.round(CONFIG.cropW * W),
    ch: Math.round(pick.card.height * W),
    skippedDisabled: pick.skipped,
    message: "",
  };
}

async function ocr(p) {
  await disarmWatchdog();               // buraya geldiyse ekran okundu, kısayol kilitte takılmadı
  const card = parseCard(p.text);
  if (!card) {
    return { action: "error", message: `Zona nömrəsi oxunmadı. Parklanma BAŞLAMADI.\nOxunan: ${String(p.text || "").slice(0, 80)}` };
  }
  if (card.distance !== null && card.distance > CONFIG.maxZoneDistanceM) {
    const d0 = await load(); d0.unknownSince = null;
    const unsure = card.distance <= CONFIG.askZoneDistanceM;
    logEvent(d0, `Zona uzaqdır: ${card.code} ${card.distance} m, SMS yoxdur${unsure ? " → soruşuldu" : ""}`); save(d0);
    if (unsure) {
      // Tek dokunuş: Mesajlar 1181'e hazır başlatma SMS'iyle açılır. 1181 onayı gelince kayıt kendiliğinden açılır (reply).
      const url = `sms:1181&body=${encodeURIComponent(buildSms(card, settingsOf(d0)))}`;
      await notify(ZONE_ASK_ID, "Ödənişli zonadasan?",
        `Ən yaxın zona ${card.code} ${card.distance} m uzaqdadır, parklanma avtomatik başladılmadı. Ödənişli zonadasansa toxun → SMS hazırdır, Göndər-ə bas.`,
        [["Parklanmanı başlat", url]], null, url);
      return { action: "far", code: card.code, distance: card.distance };
    }
    return {
      action: "far",
      code: card.code,
      distance: card.distance,
      message: `Ən yaxın zona ${card.code} ${card.distance} m uzaqdadır — deyəsən ödənişli zonada deyilsən. SMS göndərilmədi.`,
    };
  }
  const data = await load();
  const st = settingsOf(data);
  if (!st.plate) return { action: "error", message: NO_PLATE };
  const prev = data.session;
  data.unknownSince = null;              // zon okundu: durum artık biliniyor
  const previousOpen = !!(prev && prev.active);
  const lastCode = (prev && prev.code) || (data.history[0] && data.history[0].code) || "";
  // 28.11 20:43 sahada: bağlanma kaydı olmadan Bluetooth tekrar koptu, açık P20070 yeniden başlatıldı (1181 reddetti).
  // Aynı zonda açık kayıt varsa SMS yok, kayıt/başlangıç saati korunur. Uygulamadan bitirilince 1181'in ücret SMS'i kaydı kapatır.
  if (previousOpen && prev.code === card.code) {
    logEvent(data, `${card.code} artıq açıqdır → SMS yoxdur`);
    save(data);
    return { action: "skip", code: card.code, message: `${card.code} parklanması artıq açıqdır — yenidən başladılmadı.` };
  }
  if (data.lastConnectedAt && Date.now() - data.lastConnectedAt < CONFIG.afterConnectSameZoneMin * 60000 && lastCode === card.code) {
    logEvent(data, `Eyni zona (${card.code}), maşın ${minutesSince(data.lastConnectedAt)} dəq əvvəl qoşulub → SMS yoxdur`);
    save(data);
    return {
      action: "skip",
      code: card.code,
      message: `${card.code} son parklanma ilə eyni zonadır və maşın bir az əvvəl qoşulub — yeni parklanma başladılmadı.`,
    };
  }
  data.session = { active: true, code: card.code, startedAt: Date.now() };
  data.history.unshift({ at: new Date().toISOString(), code: card.code, distance: card.distance });
  data.history = data.history.slice(0, 30);
  logEvent(data, `Parklanma başladıldı: ${card.code}${card.distance !== null ? ` (${card.distance} m)` : ""}` + (previousOpen ? ` (əvvəlki ${prev.code} açıq idi)` : ""));
  save(data);
  await scheduleReminders(data.session);
  const skipped = num(p.skippedDisabled) || 0;
  return {
    action: "send",
    sms: buildSms(card, st),
    code: card.code,
    distance: card.distance,
    message:
      `Parklanma başladıldı: ${card.code}` +
      (card.distance !== null ? ` (${card.distance} m)` : "") +
      (skipped > 0 ? `\nYuxarıdakı ${skipped} əlil zonası ötürüldü.` : "") +
      (previousOpen ? `\nDİQQƏT: əvvəlki parklanma (${prev.code}, ${fmtDuration(minutesSince(prev.startedAt))} əvvəl) hələ açıq görünür — tətbiqdə yoxla!` : ""),
  };
}

// Arabaya binince (Bluetooth bağlandı). Parking hâlâ açıksa Kısayol menü gösterir:
// "Evet, bitirdim" -> {mode:"closed"}  |  "Hayır → SON gönder" -> {mode:"stop"}  |  "Açık kalsın" -> hiçbir şey
async function connected() {
  const data = await load();
  data.lastConnectedAt = Date.now();
  const s = data.session;
  const open = s && s.active;
  // Kayıt yok ama son inişte otomatik başlatma yarıda kaldı → kullanıcı elle başlatmış olabilir, yine sor.
  if (data.unknownSince && Date.now() - data.unknownSince > 24 * 3600000) data.unknownSince = null;
  const unknown = !open && data.unknownSince;
  const since = open ? s.startedAt : data.unknownSince;
  const asking = (open || unknown) && minutesSince(since) >= CONFIG.connectGraceMin;
  logEvent(data, open || unknown
    ? `Maşın qoşuldu → ${asking ? "soruşuldu" : "park çox təzədir, soruşulmadı"} (${open ? s.code : "başladıla bilməmişdi"})`
    : "Maşın qoşuldu → açıq qeyd yoxdur");
  save(data);
  if (!asking) return { action: "none", message: "" };
  const min = minutesSince(since);
  const title = open ? `${s.code} parklanması açıq görünür` : "Aktiv sessiyan var?";
  const body = (open
      ? (s.adopted ? `Açılıb: ən gec ${hhmm(s.startedAt)} (1181 bildirdi).` : `Açılıb: ${hhmm(s.startedAt)} (${fmtDuration(min)}).`)
      : `Saat ${hhmm(since)} maşından düşəndə parklanma avtomatik başladılmadı. Tətbiqdən başlatmısansa:`) +
    (isFreeTime() ? ` Bitirilməyibsə, saat ${hhmm(nextChange(Date.now(), false))} olanda yenidən ödəniş başlayacaq.` : "") +
    " Bitirmisən?";
  // Kalıcı bildirim (kilitliyken kaybolmaz) + message: telefon açıksa "Araba Bağlandı" kısayolu menüyü de hemen gösterir.
  await notify(ASK_ID, title, body,
    [["Bəli, bitirmişəm", closedURL()], ["Xeyr, SON göndər", stopSmsURL(), true]]);
  return { action: "notified", code: open ? s.code : "", minutes: min, message: `${title}\n${body}` };
}

async function closed() {
  const data = await load();
  const s = data.session;
  endSession(data, "manual");
  data.unknownSince = null;
  logEvent(data, s ? `"Bitirmişəm" → qeyd bağlandı (${s.code})` : `"Bitirmişəm" → onsuz da qeyd yox idi`);
  save(data);
  await cancelReminders();
  return { action: "ok", message: s ? `Qeyd bağlandı: ${s.code} (SMS göndərilmədi).` : "" };
}

// "SON gönder" (Parking Bitir kısayolu). Kayıt burada KAPANMAZ: SMS'in gerçekten gidip gitmediğini
// script bilemez (29.11 sahada: SON gitmedi, kayıt kapanmıştı). 1181'in bitiş SMS'i gelince kapanır;
// gelmezse birkaç dk sonra kalıcı "Parking bitti mi?" bildirimi.
async function stop() {
  const data = await load();
  const st = settingsOf(data);
  const s = data.session;
  data.lastStop = { at: Date.now(), code: s ? s.code : "" };
  data.unknownSince = null;
  if (s && s.active) {
    s.stopRequestedAt = Date.now();
    logEvent(data, `SON istəndi (${s.code}) → 1181-in bitmə SMS-i gözlənilir`);
  } else logEvent(data, "SON istəndi (açıq qeyd yox idi)");
  save(data);
  try { await Notification.removeDelivered([ASK_ID]); } catch (e) {}
  if (s && s.active) {
    await notify(STOPCHECK_ID, `${s.code} parklanması bitib?`,
      "SON göndərildi, amma 1181-dən bitmə SMS-i gəlmədi. SMS getməmiş ola bilər — AzParking tətbiqində yoxla.",
      [["Yenidən SON göndər", stopSmsURL(), true], ["Tətbiqdə bitib", closedURL()]],
      Date.now() + CONFIG.stopVerifyMin * 60000);
  }
  return {
    action: "send",
    sms: st.stopText,
    message: "",
  };
}

async function status() {
  const data = await load();
  const s = data.session;
  if (s && s.active) {
    return {
      action: "active",
      code: s.code,
      minutes: minutesSince(s.startedAt),
      message: `Parklanma hələ açıqdır: ${s.code} (~${minutesSince(s.startedAt)} dəq). Bitirməyi unutma!`,
    };
  }
  return { action: "none", message: "" };
}

// Azerbaycan harflerini ve 1181'in ASCII yazımını aynı biçime indirger: "Sessiyanı başlatdığınız" -> "sessiyani baslatdiginiz"
function norm(t) {
  const map = { "ə": "e", "ı": "i", "i̇": "i", "ş": "s", "ç": "c", "ğ": "g", "ö": "o", "ü": "u" };
  return String(t || "").toLocaleLowerCase("az")
    .replace(/i̇|[əışçğöü]/g, (c) => map[c] || c)
    .replace(/sh/g, "s").replace(/ch/g, "c").replace(/\s+/g, " ");
}
const hasAny = (low, list) => list.some((k) => low.includes(norm(k)));

async function reply(p) {
  const text = String(p.text || "").trim();
  const data = await load();
  data.replies.unshift({ at: new Date().toISOString(), text });
  data.replies = data.replies.slice(0, 20);
  logEvent(data, `1181 cavabı: ${text.slice(0, 50)}`);

  const low = norm(text);
  const s0 = data.session;
  const digitsOf = (c) => String(c || "").replace(/\D/g, "");

  // 1) Parking bitti (ücret kesildi). "balans" geçtiği için hata kontrolünden ÖNCE bakılmalı.
  if (hasAny(low, CONFIG.endKeywords)) {
    const cm = low.match(/(\d{4,6}) menteqesindeki/);
    const am = low.match(/(\d+(?:[.,]\d+)?) azn/);
    const code = cm ? cm[1] : "";
    const amount = am ? am[1].replace(",", ".") : "";
    const matches = s0 && s0.active && (!code || code === digitsOf(s0.code));
    if (matches) endSession(data, s0.stopRequestedAt ? "sms" : "1181");
    data.unknownSince = null;
    logEvent(data, `1181: parklanma bitdi${code ? ` (P${code})` : ""}${amount ? `, ${amount} AZN` : ""}${matches ? " → qeyd bağlandı" : ""}`);
    save(data);
    if (matches) await cancelReminders();
    return {
      action: "ended", code, amount,
      message: `Parklanma bitdi${code ? `: P${code}` : ""}${amount ? ` — ${amount} AZN ödənildi` : ""}.`,
    };
  }

  // 1b) SON'a "parklanma tapılmadı": 1181'de açık parking yok → kayıt açıksa kapat (1181 böyle diyor).
  if (hasAny(low, CONFIG.notFoundKeywords)) {
    const was = s0 && s0.active;
    if (was) endSession(data, "1181");
    data.unknownSince = null;
    logEvent(data, `1181: açıq parklanma yoxdur${was ? ` → qeyd bağlandı (${s0.code})` : ""}`);
    save(data);
    if (was) await cancelReminders();
    return { action: "ended", code: "", amount: "", message: was ? `1181-də açıq parklanma yoxdur — ${s0.code} qeydi bağlandı.` : "" };
  }

  // 1c) Parking sürüyor bilgisi (saatlik / "Diqqet!"). Hata değil.
  if (hasAny(low, CONFIG.activeKeywords)) {
    const cm = low.match(/(\d{4,6}) menteqesinde/);
    const code = cm ? cm[1] : "";
    let message = "";
    if (s0 && s0.active && (!code || code === digitsOf(s0.code))) {
      s0.confirmed = true;
      logEvent(data, `1181: P${code} hələ açıqdır`);
    } else if (s0 && s0.active) {
      logEvent(data, `1181: P${code} açıqdır, amma qeyddə ${s0.code}!`);
      message = `1181: P${code} zonasında açıq parklanman var (skriptin qeydində ${s0.code}). Tətbiqdə yoxla.`;
    } else if (code) {
      // Script bilmiyor: büyük ihtimalle uygulamadan elle başlatıldı → kayda al ki arabaya binince sorulsun.
      const last = data.history[0];
      const contradicts = last && last.code === "P" + code && last.endedBy === "manual" && Date.now() - new Date(last.endedAt || 0).getTime() < 12 * 3600000;
      data.session = { active: true, code: "P" + code, startedAt: Date.now(), adopted: true, confirmed: true };
      data.unknownSince = null;
      data.history.unshift({ at: new Date().toISOString(), code: "P" + code, distance: null, adopted: true });
      data.history = data.history.slice(0, 30);
      logEvent(data, `1181: P${code} açıqdır → qeydə əlavə edildi${contradicts ? " (\"bitirmişəm\" deyilmişdi!)" : " (tətbiqdən başladılıb)"}`);
      if (contradicts) message = `DİQQƏT: P${code} parklanmasını bitirdiyini demişdin, amma 1181-ə görə hələ AÇIQDIR. Tətbiqdə bitir.`;
    }
    save(data);
    if (data.session && data.session.adopted && data.session.code === "P" + code && !(s0 && s0.active)) await scheduleReminders(data.session);
    return { action: "active", code, message };
  }

  // 2) Bu zonda zaten aktif parking var (ikinci başlatma reddedildi) → hata değil.
  if (hasAny(low, CONFIG.alreadyKeywords)) {
    const cm = low.match(/(\d{4,6}) nomreli menteqede/);
    const code = cm ? cm[1] : "";
    const known = s0 && s0.active && (!code || code === digitsOf(s0.code));
    if (known) { s0.confirmed = true; }
    logEvent(data, `1181: P${code} artıq aktivdir${known ? "" : " (skriptin qeydində yoxdur!)"}`);
    save(data);
    return {
      action: "already", code,
      // Script kaydı kapalı sanıyorsa söyle: uygulamadaki parking hâlâ açık demektir.
      message: known ? "" : `1181: P${code} zonasında hələ AKTİV parklanman var. Bitirmisənsə, tətbiqdə yoxla.`,
    };
  }

  const okStart = hasAny(low, CONFIG.okKeywords);
  const failed = !okStart && hasAny(low, CONFIG.failKeywords);
  const win = CONFIG.replyWindowMin * 60000;
  const s = data.session;
  const st = data.lastStop;

  let target = "unknown";
  if (okStart && s && s.active) target = "start";
  else if (s && s.active && Date.now() - s.startedAt < win) target = "start";
  else if (st && Date.now() - st.at < win) target = "stop";

  // Onay SMS'indeki zon numarası, gönderilen zonla aynı mı?
  const m = low.match(/(\d{4,6}) nomreli menteqe/);
  const replyCode = m ? m[1] : "";
  const sentDigits = s ? String(s.code || "").replace(/\D/g, "") : "";
  const mismatch = okStart && replyCode && sentDigits && replyCode !== sentDigits;

  if (target === "start") {
    s.confirmed = failed ? false : okStart ? true : "unclear";
    s.replyText = text;
    if (replyCode) s.confirmedCode = replyCode;
    if (failed) s.active = false;
  }
  save(data);

  // Kayıt yokken başlatma onayı (ör. "Ödənişli zonadasan?" bildiriminden gönderildi) → kayda al.
  if (okStart && !(s && s.active) && replyCode) {
    data.session = { active: true, code: "P" + replyCode, startedAt: Date.now(), confirmed: true };
    data.history.unshift({ at: new Date().toISOString(), code: "P" + replyCode, distance: null });
    data.history = data.history.slice(0, 30);
    data.unknownSince = null;
    logEvent(data, `1181 təsdiqi: P${replyCode} → qeydə əlavə edildi`);
    save(data);
    try { await Notification.removeDelivered([ZONE_ASK_ID]); } catch (e) {}
    await scheduleReminders(data.session);
  }
  if (okStart) {
    return {
      action: "ok", target, code: replyCode,
      message: mismatch ? `DİQQƏT: 1181 parklanmanı ${replyCode} zonasında başladıb (göndərilən: ${sentDigits}).` : "",
    };
  }
  if (!failed) {
    if (target === "stop" && hasAny(low, CONFIG.stopOkKeywords)) {
      if (s && s.active && s.stopRequestedAt) { endSession(data, "sms"); save(data); await cancelReminders(); }
      return { action: "ok", target, message: "" };
    }
    return { action: "unclear", target, message: `1181 cavabı tanınmadı, yoxla:\n${text}` };
  }
  if (target === "stop") {
    return { action: "failed", target, message: `PARKLANMA BİTMƏMİŞ OLA BİLƏR! 1181 cavabı: ${text}` };
  }
  return {
    action: "failed",
    target,
    message: `PARKLANMA BAŞLAMADI! Balansı yoxla və ya tətbiqdən başlat.\n1181 cavabı: ${text}`,
  };
}

async function check() {
  const data = await load();
  const s = data.session;
  if (!s) return { action: "none", message: "" };
  if (s.confirmed === true) return { action: "ok", message: "" };
  if (s.confirmed === false) return { action: "failed", message: "" };
  if (s.confirmed === "unclear") {
    return { action: "noreply", message: `1181 cavabı tanınmadı — AzParking-də Sessiyalar bölməsinə bax.\n${s.replyText || ""}` };
  }
  return {
    action: "noreply",
    message: "1181-dən cavab gəlmədi — parklanma başlamamış ola bilər! Balansı yoxla və ya AzParking-dən başlat.",
  };
}

// ---------- uygulama içi menü ----------
async function setupSettings(data) {
  const cur = settingsOf(data);
  const a = new Alert();
  a.title = "Maşın nömrəsi";
  a.message = "Maşının dövlət nömrəsi (məs. 99AA999). Boşluq və tire yazsan da olar.";
  a.addTextField("10AB123", cur.plate);
  a.addAction("Davam");
  a.addCancelAction("İmtina");
  if ((await a.presentAlert()) === -1) return false;
  const plate = normPlate(a.textFieldValue(0));
  if (!/^[0-9]{2}[A-Z]{1,2}[0-9]{3}$/.test(plate)) {
    const w = new Alert();
    w.title = "Nömrənin formatı qeyri-adidir";
    w.message = `"${plate}" — yenə də yadda saxlanılsın?`;
    w.addAction("Yadda saxla");
    w.addCancelAction("Yenidən daxil et");
    if ((await w.presentAlert()) === -1) return setupSettings(data);
  }
  const o = new Alert();
  o.title = "Operatör";
  o.message = "Parklanmanı bitirmə SMS-i operatora görə dəyişir.";
  o.addAction("Bakcell (055, 099) → SON");
  o.addAction("Azercell (050, 051, 010) → SON");
  o.addAction("Nar (070, 077) → SON");
  const oi = await o.presentSheet();
  const ops = [["Bakcell", "SON"], ["Azercell", "SON"], ["Nar", "SON"]];
  const [operator, stopText] = ops[oi >= 0 ? oi : 0];
  data.settings = { plate, operator, stopText };
  save(data);
  const ok = new Alert();
  ok.title = "Yadda saxlanıldı";
  ok.message = `Nömrə: ${plate}\nBaşlatma SMS-i: ${plate}-<zona nömrəsi>\nBitirmə SMS-i: ${stopText}`;
  ok.addAction("Tamam");
  await ok.presentAlert();
  return true;
}

async function appMenu() {
  const data = await load();
  if (!settingsOf(data).plate) {
    await setupSettings(data);
    return;
  }
  const st = settingsOf(data);
  const a = new Alert();
  a.title = "AzParking Avtomatik";
  a.message = `Nömrə: ${st.plate} · bitirmə: ${st.stopText}\n` + (data.session && data.session.active
    ? `Açıq parklanma: ${data.session.code} (~${minutesSince(data.session.startedAt)} dəq)`
    : "Açıq parklanma yoxdur");
  a.addAction("Ekran şəkli ilə test et (Şəkillərdən seç)");
  a.addAction("Son parklanmalar");
  a.addAction("1181-dən gələn son cavablar");
  a.addAction("Hadisə jurnalı");
  a.addAction("Açıq parklanma qeydini sıfırla");
  a.addAction("Tənzimləmələr (nömrə / operator)");
  a.addCancelAction("Bağla");
  const i = await a.presentSheet();

  if (i === 0) {
    const img = await Photos.fromLibrary();
    const b64 = Data.fromPNG(img).toBase64String();
    const W = img.size.width, H = img.size.height;
    let msg;
    try {
      const res = await analyzeImage(b64);
      const full = res.icons.filter((x) => x.height >= 0.1);
      const pick = chooseCard(res.icons);
      msg = full.map((x, k) => `${k + 1}. kart: ${x.ratio >= CONFIG.disabledRatio ? "normal" : "ƏLİL"} (nisbət ${x.ratio.toFixed(3)})`).join("\n") || "Kart tapılmadı";
      if (pick.card) {
        msg += `\n\nSeçilən: ${pick.index + 1}. kart. Kəsilən zolaq növbəti ekranda.`;
        const ctx = new DrawContext();
        const cw = Math.round(CONFIG.cropW * W), ch = Math.round(pick.card.height * W);
        ctx.size = new Size(cw, ch);
        ctx.drawImageAtPoint(img, new Point(-Math.round(CONFIG.cropX * W), -Math.round(pick.card.top * H)));
        const r = new Alert(); r.title = "Test nəticəsi"; r.message = msg; r.addAction("Zolağı göstər");
        await r.presentAlert();
        await QuickLook.present(ctx.getImage());
        return;
      }
    } catch (e) {
      msg = `Xəta: ${e.message}`;
    }
    const r = new Alert(); r.title = "Test nəticəsi"; r.message = msg; r.addAction("Oldu");
    await r.presentAlert();
  } else if (i === 1 || i === 2) {
    const list = i === 1
      ? data.history.slice(0, 10).map((x) => `${fmtAt(x.at)}  ${x.code}${x.distance !== null ? `  (${x.distance} m)` : ""}`)
      : data.replies.slice(0, 8).map((x) => `${fmtAt(x.at)}\n${x.text}`);
    const r = new Alert();
    r.title = i === 1 ? "Son parklanmalar" : "Son 1181 cavabları";
    r.message = list.length ? list.join(i === 1 ? "\n" : "\n\n") : "Hələ qeyd yoxdur.";
    r.addAction("Oldu");
    await r.presentAlert();
  } else if (i === 3) {
    const r = new Alert();
    r.title = "Hadisə jurnalı";
    r.message = data.log.length
      ? data.log.map((x) => { const d = new Date(x.at); return `${d.getDate()}.${d.getMonth() + 1} ${hhmm(d.getTime())}  ${x.e}`; }).join("\n")
      : "Hələ qeyd yoxdur.";
    r.addAction("Oldu");
    await r.present();
  } else if (i === 4) {
    data.session = null;
    logEvent(data, "Açıq qeyd əllə sıfırlandı");
    save(data);
    await cancelReminders();
  } else if (i === 5) {
    await setupSettings(data);
  }
}

// ---------- giriş ----------
// Kısayoldan gelen girdiyi bulur. Scriptable'ın yeni "Run Script" eylemi sözlüğü
// liste veya başka bir nesne içine sarabildiği için sarmaları açar.
function unwrap(v, depth = 0) {
  if (depth > 5 || v === undefined || v === null) return null;
  if (typeof v === "string") {
    const s = v.trim();
    if (!s) return null;
    try { return unwrap(JSON.parse(s), depth + 1); } catch (e) { return { mode: s }; }
  }
  if (Array.isArray(v)) {
    for (const x of v) { const r = unwrap(x, depth + 1); if (r && r.mode) return r; }
    return null;
  }
  if (typeof v === "object") {
    if (v.mode) return v;
    for (const k of Object.keys(v)) { const r = unwrap(v[k], depth + 1); if (r && r.mode) return r; }
  }
  return null;
}

function describeArgs() {
  const parts = [];
  for (const k of ["shortcutParameter", "plainTexts", "queryParameters", "fileURLs"]) {
    let v;
    try { v = args[k]; } catch (e) { continue; }
    if (v === undefined || v === null) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    let s;
    try { s = JSON.stringify(v); } catch (e) { s = String(v); }
    parts.push(`${k}=${String(s).slice(0, 120)}`);
  }
  return parts.join(" | ") || "hiç girdi yok";
}

let param = null;
for (const src of [args.shortcutParameter, args.plainTexts, args.queryParameters]) {
  param = unwrap(src);
  if (param) break;
}
const fromShortcut = args.shortcutParameter !== undefined && args.shortcutParameter !== null;

if (!param && (fromShortcut || !config.runsInApp)) {
  Script.setShortcutOutput({ action: "error", message: `Qısayoldan mode gəlmədi. Gələn: ${describeArgs()}` });
} else if (param) {
  const mode = String(param.mode || "").toLowerCase();
  const handlers = { pre, scan, ocr, stop, status, reply, check, connected, closed };
  let out;
  try {
    out = handlers[mode] ? await handlers[mode](param) : { action: "error", message: `Naməlum rejim: ${mode}` };
  } catch (e) {
    out = { action: "error", message: `Xəta: ${e}` };
  }
  // Boş mesajı hiç gönderme: Kısayollar'daki "has any value" boş metni de "değer var" sayıyor (27.11 telefonda görüldü)
  if (out && typeof out === "object" && !out.message) delete out.message;
  Script.setShortcutOutput(out);
  if (!fromShortcut && config.runsInApp && out && out.message) {
    const al = new Alert(); al.title = "AzParking"; al.message = out.message; al.addAction("Oldu"); await al.present();
  }
} else if (config.runsInApp) {
  await appMenu();
}
Script.complete();
