// Scriptable API'lerini taklit ederek script modlarını Node'da test eder.
// Çalıştırma: npm install && npm test
import fs from 'fs'; import assert from 'assert'; import { PNG } from 'pngjs'; import jpeg from 'jpeg-js';
const SCRIPT = process.argv[2] || new URL('../Azparking.js', import.meta.url).pathname;
const IMG = (f) => new URL('../test-images/' + f, import.meta.url).pathname;
const src = fs.readFileSync(SCRIPT, 'utf8');
const store = {};
globalThis.FileManager = { iCloud: () => ({ joinPath:(a,b)=>a+'/'+b, documentsDirectory:()=>'/d',
  fileExists:p=>p in store, isFileDownloaded:()=>true, downloadFileFromiCloud:async()=>{},
  readString:p=>store[p], writeString:(p,s)=>{store[p]=s;} }) };
globalThis.config = { runsInApp:false };
const pending = {};                                                     // zamanlanmış bildirimler (id -> {at, body, actions})
globalThis.Notification = class { constructor(){ this.actions=[] } setTriggerDate(d){ this.at=d }
  addAction(t,u){ this.actions.push([t,u]) } async schedule(){ pending[this.identifier]={ at:this.at, title:this.title, body:this.body, actions:this.actions, openURL:this.openURL } }
  static async removePending(ids){ for (const i of ids) delete pending[i] }
  static async removeDelivered(ids){ for (const i of ids) delete pending[i] } };
const hm = (d) => d.toTimeString().slice(0,5);
globalThis.WebView = class { async loadHTML(){} async evaluateJavaScript(js){
  const m = js.match(/data:(image\/\w+);base64,([A-Za-z0-9+/=]+)'/); const buf = Buffer.from(m[2],'base64');
  const img = m[1]==='image/png' ? PNG.sync.read(buf) : jpeg.decode(buf);
  const analyzeIcons = new Function(js.slice(0, js.indexOf('var img = new Image()')) + ';return analyzeIcons;')();
  return JSON.stringify({ w:img.width, h:img.height, icons:analyzeIcons(img.data,img.width,img.height) }); } };
const RealDate = Date;
async function call(param, when) {
  if (when) { const f = new RealDate(when).getTime();
    globalThis.Date = class extends RealDate { constructor(...a){ super(...(a.length?a:[f])) } static now(){ return f } }; }
  let out; globalThis.args = { shortcutParameter: param };
  globalThis.Script = { setShortcutOutput:o=>out=o, complete:()=>{}, name:()=>'Azparking' };
  await new (Object.getPrototypeOf(async function(){}).constructor)(src)();
  globalThis.Date = RealDate; return out;
}
const T = '2026-11-26T13:20:00'; // perşembe, ücretli saat
const b64 = (f) => fs.readFileSync(IMG(f)).toString('base64');
(async () => {
const generic = true;
if (generic) {
  assert.equal((await call({mode:'ocr',text:'P11200 40 m'},T)).action, 'error'); // plaka yok
  store['/d/azparking-data.json'] = JSON.stringify({ settings:{ plate:'99AA999', operator:'Bakcell', stopText:'SON' } });
}
assert.equal((await call({mode:'pre'},T)).action, 'go');
assert.equal((await call([{mode:'pre'}],T)).action, 'go');                       // sarılmış girdi
assert.equal((await call({mode:'pre'},'2026-11-29T13:00:00')).action, 'skip');   // pazar
assert.equal((await call({mode:'pre'},'2026-11-26T23:00:00')).action, 'skip');   // gece
let r = await call({mode:'scan',img:b64('azparking-list-585.png'),w:1170,h:2532},T);
assert.equal(r.action,'crop'); assert.equal(r.skippedDisabled,0); assert(Math.abs(r.y-1698)<6);
r = await call({mode:'scan',img:b64('azparking-list-disabled-first-585.png'),w:1170,h:2532},T);
assert.equal(r.action,'crop'); assert.equal(r.skippedDisabled,1);                // engelli zon atlandı
assert.equal((await call({mode:'ocr',text:'P11200 407 m\nHəsən bəy Zərdabi'},T)).action,'far');
r = await call({mode:'ocr',text:'P1I2OO 85 m'},T);
assert.equal(r.action,'send'); assert.equal(r.sms,'99AA999-11200');
assert.equal((await call({mode:'pre'},'2026-11-26T13:22:00')).action,'skip');    // 5 dk içinde tekrar
const SMS1181 = '99AA999 nomreli avtomobil 11200 nomreli menteqede parklanma edildi. Sessiyani sonlandirmaq uchun parklanmani bashlatdiginiz mobil nomreden SON yazib 1181-e sms gondermeyi unutmayin. Mobil tetbiqi yuklemek uchun kechid edin: https://app.azparking.az';
r = await call({mode:'reply',text:SMS1181},'2026-11-26T13:20:20');               // gerçek onay SMS'i (27.11.2026)
assert.equal(r.action,'ok'); assert.equal(r.code,'11200'); assert.equal('message' in r, false);   // boş mesaj gönderilmez
assert.equal((await call({mode:'check'},'2026-11-26T13:21:30')).action,'ok');
assert.equal((await call('stop','2026-11-26T14:00:00')).sms,'SON');
assert.equal((await call({mode:'reply',text:'Salam, kampaniya'},'2026-11-26T14:00:30')).action,'unclear');
await call({mode:'closed'},'2026-11-26T14:05:00');
// --- arabaya binince (connected) / elle bitirme (closed) / yedek kural (timeout) ---
const startAt = async (when) => { const x = await call({mode:'ocr',text:'P11200 85 m'}, when); assert.equal(x.action,'send'); };
const sess = () => JSON.parse(store['/d/azparking-data.json']).session;
await startAt('2026-11-27T10:00:00');
assert.equal((await call({mode:'connected'},'2026-11-27T10:01:00')).action,'none');   // Bluetooth kopması, sorma
r = await call({mode:'connected'},'2026-11-27T11:25:00');
assert.equal(r.action,'notified'); assert(r.message.includes('Bitirmisən?'));        // telefon açıksa menü + kalıcı bildirim
assert(pending['azparking-ask'].body.includes("Açılıb: 10:00 (1 saat 25 dəq)"));
assert.equal(pending['azparking-ask'].actions[0][1],'scriptable:///run/Azparking?mode=closed');
r = await call({mode:'closed'},'2026-11-27T11:25:10');                                 // "Zaten bitirdim"
assert.equal(r.action,'ok'); assert.equal(sess(), null);
assert.equal(JSON.parse(store['/d/azparking-data.json']).history[0].endedBy,'manual');
r = await call({mode:'connected'},'2026-11-27T11:30:00');
assert.equal(r.action,'none'); assert.equal('message' in r, false);                  // menü açılmasın
r = await call({mode:'ocr',text:'P11200 85 m'},'2026-11-27T12:00:00');
assert(!r.message.includes('hələ açıq görünür'));                                            // elle bitirme sonrası yanlış uyarı yok
// --- 29.11 saha hatası: "Hayır, SON gönder" sonrası SMS gitmedi ama kayıt kapanmıştı ---
r = await call({mode:'stop'},'2026-11-27T12:30:00');
assert.equal(r.sms,'SON'); assert.equal(r.action,'send');
assert(sess() && sess().active && sess().stopRequestedAt);                           // kayıt AÇIK kalır
assert(pending['azparking-before-free']);                                              // hatırlatmalar silinmez
assert.equal(hm(pending['azparking-stop-check'].at),'12:33');                          // 3 dk sonra "bitti mi?"
assert.equal(pending['azparking-stop-check'].actions[1][1],'scriptable:///run/Azparking?mode=closed');
r = await call({mode:'reply',text:'99AA999 nomreli avtomobilin 2026-11-27 12:00 tarixinde 11200 menteqesindeki parklanmasi bitdi. Balansinizdan 0.7 AZN vesait silindi.'},'2026-11-27T12:31:00');
assert.equal(r.action,'ended'); assert.equal(sess(), null);
assert.equal(JSON.parse(store['/d/azparking-data.json']).history[0].endedBy,'sms');
assert(!pending['azparking-stop-check']);                                              // bitiş SMS'i bildirimi iptal etti
// SON gitmediyse: kayıt açık, bildirim kalır, "Uygulamada bitti" kapatır
await startAt('2026-11-27T13:00:00');
await call({mode:'stop'},'2026-11-27T14:00:00');
assert(sess().active); assert(pending['azparking-stop-check']);
await call({mode:'closed'},'2026-11-27T14:05:00');
assert.equal(sess(), null); assert(!pending['azparking-stop-check']);
// --- yedek kural: oturum kendiliğinden kapanmaz, hatırlatma kurulur ---
await startAt('2026-11-27T18:00:00');                                                  // cuma 18:00, unutuldu
assert.equal(hm(pending['azparking-before-free'].at),'21:45');
assert.equal(pending['azparking-before-paid'].at.getDate(),28);
assert.equal(hm(pending['azparking-before-paid'].at),'06:45');
assert(pending['azparking-before-paid'].body.includes('07:00'));
assert.equal(pending['azparking-before-free'].actions[1][1],'scriptable:///run/Azparking?mode=closed');
assert.equal((await call({mode:'status'},'2026-11-28T08:00:00')).action,'active');     // ertesi sabah hâlâ açık
r = await call({mode:'connected'},'2026-11-27T23:00:00');                              // gece arabaya bindi
assert.equal(r.action,'notified'); assert(pending['azparking-ask'].body.includes("saat 07:00 olanda yenidən ödəniş"));
await call({mode:'closed'},'2026-11-27T23:00:10');
assert.equal(Object.keys(pending).length,0);                                          // bitince hatırlatmalar silinir
await startAt('2026-11-28T20:00:00');                                                  // cumartesi 20:00 -> pazar ücretsiz
assert.equal(hm(pending['azparking-before-free'].at),'21:45');
assert.equal(pending['azparking-before-paid'].at.getDay(),1);                          // pazartesi 06:45
assert.equal(hm(pending['azparking-before-paid'].at),'06:45');
await call({mode:'closed'},'2026-11-30T21:00:00');
await startAt('2026-11-30T21:50:00');                                                  // 21:45 geçti -> sadece sabah
assert(!pending['azparking-before-free']); assert(pending['azparking-before-paid']);
r = await call({mode:'stop'},'2026-11-30T22:30:00');
assert(pending['azparking-before-paid'] && pending['azparking-stop-check']);           // 1181 onayına kadar kalır
await call({mode:'reply',text:'Parklanma sonlandirildi.'},'2026-11-30T22:31:00');     // (varsayımsal) SON onayı
assert.equal(sess(), null); assert.equal(Object.keys(pending).length,0);
// --- 28.11 saha hatası: dönüşte bağlan → kop → aynı yerde 2. parking ---
const db = () => JSON.parse(store['/d/azparking-data.json']);
await startAt('2026-12-01T13:00:00');                                                  // salı 13:00 park
assert.equal((await call({mode:'connected'},'2026-12-01T15:00:00')).action,'notified');     // dönüş
r = await call({mode:'pre'},'2026-12-01T15:01:00');                                    // Bluetooth bir anlık koptu
assert.equal(r.action,'skip'); assert(r.message.includes('park sayılmadı'));
await call({mode:'closed'},'2026-12-01T15:02:00');                                     // "Evet, bitirdim"
assert.equal((await call({mode:'pre'},'2026-12-01T15:05:00')).action,'go');           // 3 dk geçti -> ekran okunur
r = await call({mode:'ocr',text:'P11200 40 m'},'2026-12-01T15:05:20');                // ama aynı zon
assert.equal(r.action,'skip'); assert(!('sms' in r));
r = await call({mode:'ocr',text:'P10524 60 m'},'2026-12-01T15:08:00');                // kısa sürüp başka zona park
assert.equal(r.action,'send'); assert.equal(r.sms,'99AA999-10524');
await call({mode:'closed'},'2026-12-01T17:00:00');
assert.equal((await call({mode:'pre'},'2026-12-01T17:30:00')).action,'go');           // bağlanmadan çok sonra
assert.equal((await call({mode:'ocr',text:'P10524 60 m'},'2026-12-01T17:30:20')).action,'send'); // aynı zon ama 15 dk geçti
assert(db().log.some((x) => x.e.includes('park sayılmadı')));
assert(db().log.some((x) => x.e.startsWith('Maşın qoşuldu → soruşuldu')));
assert(db().log.length <= 40);
// --- 28.11 gerçek 1181 mesajları ---
await startAt('2026-12-02T15:34:00');                                                  // P11200
r = await call({mode:'reply',text:'Sizin 11200 nomreli menteqede 99AA999 NV aid aktiv parklanmaniz var. Hemin parklanmani sonlandirib yeni parklanma ede bilersiniz. Mobil tetbiqi yuklemek uchun https://app.azparking.az linkini izleyin.'},'2026-12-02T15:40:00');
assert.equal(r.action,'already'); assert.equal('message' in r, false);                // bildiği parking: sessiz
assert.equal((await call({mode:'status'},'2026-12-02T15:41:00')).action,'active');
r = await call({mode:'reply',text:'99AA999 nomreli avtomobilin 2026-12-02 15:34 tarixinde 11200 menteqesindeki parklanmasi bitdi. Balansinizdan 0.7 AZN vesait silindi. Suretli odenish etmek uchun mobil tetbiqi yukleyin: https://app.azparking.az'},'2026-12-02T16:20:00');
assert.equal(r.action,'ended'); assert.equal(r.amount,'0.7'); assert(r.message.includes('P11200'));
assert.equal((await call({mode:'status'},'2026-12-02T16:21:00')).action,'none');       // kayıt kendiliğinden kapandı
assert.equal(db().history[0].endedBy,'1181');
assert.equal((await call({mode:'connected'},'2026-12-02T16:30:00')).action,'none');   // arabaya binince soru yok
r = await call({mode:'reply',text:'Sizin 11200 nomreli menteqede 99AA999 NV aid aktiv parklanmaniz var.'},'2026-12-02T17:00:00');
assert.equal(r.action,'already'); assert(r.message.includes('AKTİV'));                 // script kapalı sanıyorsa uyar
// --- kilitli telefon bekçisi (28.11) ---
for (const k of Object.keys(pending)) delete pending[k];
assert.equal((await call({mode:'pre'},'2026-12-03T10:00:00')).action,'go');
assert(pending['azparking-start-watchdog']); assert.equal(hm(pending['azparking-start-watchdog'].at),'10:02');
assert(pending['azparking-start-watchdog'].openURL.includes('Parklanman%C4%B1%20ba%C5%9Flat'));
await call({mode:'ocr',text:'P10776 50 m'},'2026-12-03T10:00:30');                    // zon okundu -> bekçi iptal
assert(!pending['azparking-start-watchdog']);
assert.equal((await call({mode:'pre'},'2026-12-03T12:00:00')).action,'go');           // kilitli: ocr hiç gelmez
assert(pending['azparking-start-watchdog']);                                           // -> 12:02'de bildirim kalır
await call({mode:'connected'},'2026-12-03T14:00:00'); assert(pending['azparking-ask']);
await call({mode:'reply',text:'99AA999 nomreli avtomobilin 2026-12-03 10:00 tarixinde 10776 menteqesindeki parklanma. Balansinizdan 1.4 AZN vesait silindi.'},'2026-12-03T14:05:00');
assert(!pending['azparking-ask']);                                                     // ücret SMS'i soruyu kaldırdı
// --- 28.11 akşam günlüğü ---
for (const k of Object.keys(pending)) delete pending[k];
await startAt('2026-12-04T20:19:00');                                                   // P11200 açık
r = await call({mode:'ocr',text:'P11200 4 m'},'2026-12-04T20:43:00');                   // bağlanmadan tekrar kopma
assert.equal(r.action,'skip'); assert(!('sms' in r)); assert.equal(hm(new Date(sess().startedAt)),'20:19');
r = await call({mode:'connected'},'2026-12-04T23:31:00');
assert.equal(pending['azparking-ask'].actions[1][1],'sms:1181&body=SON');               // düğme Mesajlar'ı açar
assert.equal(pending['azparking-before-paid'].actions[0][1],'sms:1181&body=SON');
r = await call({mode:'reply',text:'Parklanma tapilmadi. Parklanmani sonlandirmaq uchun ...'},'2026-12-04T23:40:00');
assert.equal(r.action,'ended'); assert.equal(sess(), null); assert(!pending['azparking-ask']);
r = await call({mode:'reply',text:'Parklanma tapilmadi. Parklanmani sonlandirmaq uchun ...'},'2026-12-05T14:12:00');
assert.equal(r.action,'ended'); assert.equal('message' in r, false);                     // kayıt yokken sessiz, yanlış alarm yok
// --- 1181 bilgi mesajları (28.11 tam metin) ---
for (const k of Object.keys(pending)) delete pending[k];
const HOURLY = (c) => `${c} menteqesinde 99AA999 nomreli neqliyyat vasitesinin parklanma muddeti novbeti saata kechecek. Mobil tetbiq vasitesile suretli odenish edin: https://app.azparking.az`;
const DIQQET = (c) => `Diqqet! 99AA999 nomreli avtomobilin ${c} menteqesinde aktiv sessiyasi var. Parklanma erazisini terk ederken sessiyani sonlandirmagi unutmayin. Mobil tetbiqi yuklemek uchun: https://app.azparking.az`;
await startAt('2026-12-07T20:19:00');                                                   // P11200
r = await call({mode:'reply',text:HOURLY('11200')},'2026-12-07T21:12:00');
assert.equal(r.action,'active'); assert.equal('message' in r, false);                  // bilinen parking: sessiz
r = await call({mode:'reply',text:DIQQET('11200')},'2026-12-07T22:05:00');
assert.equal(r.action,'active'); assert.equal('message' in r, false);
await call({mode:'reply',text:'99AA999 nomreli avtomobilin 2026-12-07 20:19 tarixinde 11200 menteqesindeki parklanmasina gore balansinizdan 0.8 AZN vesait silindi.'},'2026-12-07T23:33:00');
assert.equal(sess(), null);
// uygulamadan elle başlatılan parking: script bilmiyor → saatlik mesajla kayda alınır, arabaya binince sorulur
r = await call({mode:'reply',text:HOURLY('10094')},'2026-12-08T10:53:00');
assert.equal(r.action,'active'); assert.equal('message' in r, false);
assert.equal(sess().code,'P10094'); assert(sess().adopted); assert(pending['azparking-before-free']);
r = await call({mode:'connected'},'2026-12-08T12:00:00');
assert.equal(r.action,'notified'); assert(pending['azparking-ask'].body.startsWith('Açılıb: ən gec 10:53'));
// "bitirdim" denmiş ama 1181 hâlâ açık diyor → uyar
await call({mode:'closed'},'2026-12-08T12:00:10');
r = await call({mode:'reply',text:HOURLY('10094')},'2026-12-08T12:53:00');
assert(r.message.includes('hələ AÇIQDIR')); assert(sess().active);
// --- 30.11 kullanıcı isteği: kilitli telefonda başlatılamadı, elle başlattı → dönüşte yine sor ---
for (const k of Object.keys(pending)) delete pending[k];
await call({mode:'closed'},'2026-12-09T09:00:00');
assert.equal((await call({mode:'pre'},'2026-12-09T10:00:00')).action,'go');           // ocr hiç gelmedi (kilitli)
r = await call({mode:'connected'},'2026-12-09T11:30:00');
assert.equal(r.action,'notified'); assert(r.message.startsWith('Aktiv sessiyan var?'));
assert(pending['azparking-ask'].body.includes("Saat 10:00 maşından düşəndə"));
assert.equal(pending['azparking-ask'].actions[0][1],'scriptable:///run/Azparking?mode=closed');
await call({mode:'closed'},'2026-12-09T11:30:10');                                     // "Evet, bitirdim"
assert.equal((await call({mode:'connected'},'2026-12-09T12:00:00')).action,'none');   // bir daha sormaz
// "Hayır, SON gönder" → 1181 ücret SMS'i → kapanır
await call({mode:'pre'},'2026-12-09T13:00:00');
assert.equal((await call({mode:'connected'},'2026-12-09T14:00:00')).action,'notified');
await call({mode:'reply',text:'99AA999 nomreli avtomobilin 2026-12-09 13:02 tarixinde 10776 menteqesindeki parklanmasina gore balansinizdan 0.7 AZN vesait silindi.'},'2026-12-09T14:01:00');
assert.equal((await call({mode:'connected'},'2026-12-09T15:00:00')).action,'none');
// zon okundu ama uzak (ücretli zon değil) → sorma
await call({mode:'pre'},'2026-12-09T16:00:00'); await call({mode:'ocr',text:'P11200 900 m'},'2026-12-09T16:00:20');
assert.equal((await call({mode:'connected'},'2026-12-09T17:00:00')).action,'none');
// bağlanır bağlanmaz Bluetooth titremesi: 3 dk içinde sorma
await call({mode:'pre'},'2026-12-09T18:00:00');
assert.equal((await call({mode:'connected'},'2026-12-09T18:01:00')).action,'none');
// --- 4.12: mesafe sınırı 100 m, 100–300 m arası sor ---
for (const k of Object.keys(pending)) delete pending[k];
await call({mode:'closed'},'2026-12-10T09:00:00');
r = await call({mode:'ocr',text:'P11200 90 m'},'2026-12-10T10:00:00');
assert.equal(r.action,'send');                                                         // 100 m altı: otomatik
await call({mode:'closed'},'2026-12-10T10:30:00');
await call({mode:'pre'},'2026-12-10T11:00:00');
r = await call({mode:'ocr',text:'P10524 180 m'},'2026-12-10T11:00:20');
assert.equal(r.action,'far'); assert(!('sms' in r)); assert.equal('message' in r, false);
assert.equal(pending['azparking-zone-ask'].actions[0][1],'sms:1181&body=99AA999-10524');
assert.equal(pending['azparking-zone-ask'].openURL,'sms:1181&body=99AA999-10524');
assert.equal(sess(), null);
assert.equal((await call({mode:'connected'},'2026-12-10T12:00:00')).action,'none');   // ücretsiz otopark: dönüşte soru yok
// bildirimden gönderildi → 1181 onayı kaydı açar
await call({mode:'pre'},'2026-12-10T13:00:00'); await call({mode:'ocr',text:'P10524 180 m'},'2026-12-10T13:00:20');
r = await call({mode:'reply',text:SMS1181.replace('11200','10524')},'2026-12-10T13:02:00');
assert.equal(r.action,'ok'); assert.equal(sess().code,'P10524'); assert(!pending['azparking-zone-ask']);
assert.equal((await call({mode:'connected'},'2026-12-10T14:00:00')).action,'notified');
await call({mode:'closed'},'2026-12-10T14:00:10');
// 300 m üstü: sessiz
for (const k of Object.keys(pending)) delete pending[k];
r = await call({mode:'ocr',text:'P10524 450 m'},'2026-12-10T15:00:00');
assert.equal(r.action,'far'); assert(r.message.includes('450 m')); assert(!pending['azparking-zone-ask']);
console.log('Tüm testler geçti:', SCRIPT.split('/').pop());
})().catch((e) => { console.error(e); process.exit(1); });
