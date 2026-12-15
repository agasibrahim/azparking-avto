# AzParking Avto-Park 🚗📱

**Maşından düşürsən, iPhone parklanmanı özü başladır.**

Bakıda AzParking ödənişli zonasında park edib parklanmanı başlatmağı unutmaq cərimə ilə nəticələnə bilər. Bu layihə iPhone-un
**Qısayollar (Shortcuts)** tətbiqi və **Scriptable** ilə işləyir. Maşının Bluetooth-u ayrılan kimi telefon AzParking tətbiqini açır,
ən yaxın zonanı ekrandan oxuyur və 1181-ə `NÖMRƏ-ZONA` SMS-i göndərir. Maşına qayıdanda isə parklanmanı bitirib-bitirmədiyini soruşur.

> ⚠️ **Rəsmi deyil.** Bu, AzParking ilə əlaqəsi olmayan şəxsi hobbi layihəsidir. Heç bir zəmanət yoxdur: skript
> parklanmanın həqiqətən açıldığını yalnız 1181-in cavabından bilir. Cərimə riski istifadəçinin öz üzərindədir.
> Hər parkdan sonra 1181-dən təsdiq SMS-inin gəldiyinə göz atmaq tövsiyə olunur.

---

## Necə işləyir?

```
 Maşın Bluetooth-u ayrıldı
          │
          ▼
 «Parklanmanı başlat» qısayolu
   ├─ Pulsuz saatdır? (22:00–07:00, bazar)  → heç nə etmir
   ├─ AzParking tətbiqini açır → ekran şəkli çəkir
   ├─ Scriptable: siyahıdakı ilk zona kartını tapır (əlillər üçün zonaları buraxır)
   ├─ Mətn tanıma: «P11200 · 35 m»
   └─ Məsafə ≤ 100 m → 1181-ə SMS: 99AA999-11200
          │
          ▼
 1181 cavab verir → «1181 cavabı» qısayolu cavabı oxuyur
   ├─ «parklanma edildi»      → qeyd açılır, xatırlatmalar qurulur
   ├─ «aktiv parklanmanız var» → ikinci dəfə başladılmır
   └─ «vəsait silindi»        → parklanma bitdi, qeyd bağlanır
          │
          ▼
 Maşına qayıtdın, Bluetooth qoşuldu
   └─ «Maşın qoşuldu»: açıq parklanma varsa soruşur
        [Bəli, bitirmişəm]   [Xeyr, SON göndər]
```

### Əsas xüsusiyyətlər

- **Avtomatik başlatma.** Bluetooth ayrılanda zonanı oxuyur və 1181-ə SMS göndərir.
- **Pulsuz saatlarda işləmir.** 22:00–07:00 arası və bazar günü heç nə etmir.
- **Məsafə yoxlaması.** Zona 100 m-dən yaxındırsa SMS avtomatik gedir.
  - 100–300 m arası olanda SMS getmir. Əvəzinə «Ödənişli zonadasan?» bildirişi gəlir; ona bir toxunuşla SMS hazırlanır.
  - 300 m-dən uzaqdırsa heç nə etmir. Pulsuz dayanacaqda park edəndə yaxındakı zona səbəbindən pul getmir.
- **Təkrar başlatmadan qorunma.** Bluetooth bir anlıq qopub yenidən qoşulanda eyni zonada ikinci parklanma açılmır.
  Həmin zonada açıq parklanma varsa SMS getmir.
- **Qayıdanda sual.** Maşına minəndə açıq parklanma varsa «Bitirmisən?» soruşur. Avtomatik başlatma yarıda qalıbsa
  (məsələn, telefon kilidli idi) yenə soruşur, çünki bəlkə tətbiqdən əllə başlatmısan.
- **SON yoxlaması.** SON göndəriləndən 3 dəqiqə sonra 1181-dən bitmə SMS-i gəlməyibsə yenə xəbərdarlıq edir.
- **Xatırlatmalar.** Açıq parklanma qalıbsa 21:45-də və 06:45-də bildiriş gəlir (AzParking açıq sessiyadan səhər 07:00-da yenə pul alır).
- **1181 mesajlarını anlayır.** Saatın dəyişməsi, «aktiv sessiyanız var», «parklanma tapılmadı», ödəniş SMS-i.
  Tətbiqdən əllə başlatdığın parklanmanı da 1181-in mesajından öyrənir.
- **Hadisə jurnalı.** Scriptable-da son 40 hadisə saxlanılır; problem olanda nə baş verdiyini görmək olur.

---

## Nə lazımdır?

| | |
|---|---|
| 📱 iPhone | iOS 26-da sınaqdan keçib (köhnə versiyalarda Qısayollar menyuları fərqli görünə bilər) |
| 🅿️ [AzParking](https://apps.apple.com/az/search?term=azparking) tətbiqi | Daxil olunmuş, **məkan icazəsi açıq** (məsafə buradan oxunur) |
| 🧩 [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) | Pulsuzdur |
| 🔗 Qısayollar (Shortcuts) | iPhone-da hazır gəlir |
| 🚗 Bluetooth-lu maşın | Adi Bluetooth və ya CarPlay |
| 📶 Azərbaycan nömrəsi | Ödəniş bu nömrənin balansından çıxılır. **Yalnız Bakcell-də sınanıb.** |

---

## Quraşdırma (təxminən 15 dəqiqə)

### 1. Scriptable-ı yüklə
App Store-dan **Scriptable** tətbiqini yüklə və bir dəfə aç.

### 2. Skripti əlavə et
**Yol A — kopyala-yapışdır (tövsiyə olunur):**
1. Bu səhifədə [`Azparking.js`](Azparking.js) faylını aç → **Raw** → hamısını kopyala.
2. Scriptable → sağ yuxarıda **+** → kodu yapışdır.
3. Yuxarıdakı adı **`Azparking`** et. Ad dəqiq belə olmalıdır, çünki qısayollar skripti bu adla çağırır.

**Yol B — fayl ilə:** [`Azparking.scriptable`](Azparking.scriptable) faylını iPhone-a endir və **Fayllar (Files)** tətbiqində ona toxunub
Scriptable ilə aç. Ad yenə `Azparking` olmalıdır.

### 3. Nömrəni yaz
Scriptable-da **Azparking**-ə toxun. İlk açılışda soruşur:
- **Maşının dövlət nömrəsi**, məsələn `99AA999` (boşluq və tire yazsan da olar)
- **Operator** (Bakcell / Azercell / Nar)

Sonra **bildiriş icazəsi (Notifications)** istəyəcək → **İcazə ver (Allow)**. Bildirişlər bu sistemin əsas hissəsidir.

Sonradan dəyişmək üçün: Scriptable → Azparking → **Tənzimləmələr (nömrə / operator)**.

> **Qeyd — iCloud Drive:** Skript məlumatlarını iCloud Drive-da (`Scriptable/azparking-data.json`) saxlayır.
> «iCloud is not supported» xətası çıxarsa: Parametrlər (Settings) → adın (Apple Account) → iCloud → **Drive** → **Bu iPhone-u sinxronlaşdır
> (Sync this iPhone)** açıq olsun və tətbiqlər siyahısında **Scriptable** açılsın. Sonra Scriptable-ı bağlayıb yenidən aç.
> Bu seçim Parametrlər (Settings) → Scriptable səhifəsində yoxdur.

### 4. Qısayolları əlavə et
Aşağıdakı 4 linki iPhone-da aç və hər birində **Qısayol əlavə et (Add Shortcut)** düyməsinə bas. **Adları dəyişmə.**

| Qısayol | Nə edir | Link |
|---|---|---|
| **Parklanmanı başlat** | Zonanı oxuyur, 1181-ə SMS göndərir | [Əlavə et](https://www.icloud.com/shortcuts/b9e75ea4add5490eacdc4c6fa516b94f) |
| **Parklanmanı bitir** | 1181-ə `SON` göndərir | [Əlavə et](https://www.icloud.com/shortcuts/696302551392497f93dd946723281203) |
| **Maşın qoşuldu** | Qayıdanda «bitirmisən?» soruşur | [Əlavə et](https://www.icloud.com/shortcuts/4b16648f4fef412cbb28941e948e4ffe) |
| **1181 cavabı** | 1181-dən gələn SMS-i skriptə ötürür | [Əlavə et](https://www.icloud.com/shortcuts/b37fc59931bc44d4b5f2aa760519711b) |

> «Parklanmanı başlat» adı dəqiq belə qalmalıdır. «Başladıla bilmədi» bildirişinə toxunanda skript bu qısayolu adı ilə yenidən işə salır.

**İlk işə salma:** hər qısayolu bir dəfə **telefonun kilidi açıq ikən** ▶ ilə işə sal. iOS ilk dəfə «SMS göndərməyə icazə verilsin?»,
«Scriptable-a məlumat ötürülsün?» kimi suallar verəcək. Hamısına **Həmişə icazə ver (Always Allow)** de. Kilid ekranında bu suallar görünmür
və qısayol yarıda qalır.

### 5. Avtomatlaşdırmalarda öz maşınını seç
Avtomatlaşdırmalar qısayollarla birlikdə gəlir. Sən yalnız Bluetooth cihazını dəyişməlisən, çünki hər maşının adı fərqlidir.

1. Qısayollar (Shortcuts) → **Parklanmanı başlat** → **⋯**. Ən yuxarıda `When BMW 21734 is Disconnected` yazılıb.
   **BMW 21734** yazısına toxun və **öz maşınını** seç. (Maşın siyahıda yoxdursa, əvvəlcə telefonu ona Bluetooth ilə bir dəfə qoş.)
2. **Maşın qoşuldu** qısayolunda da eynisini et (`Connected`).
3. Hər üç qısayolda (**Parklanmanı başlat**, **Maşın qoşuldu**, **1181 cavabı**) yuxarıdakı blokda **Avtomatlaşdırma (Automation)** açıq,
   **İşə salmazdan əvvəl təsdiq (Confirm Before Run)** isə söndürülmüş olmalıdır.

Qısayollar (Shortcuts) → **Avtomatlaşdırma (Automation)** bölməsində 3 sətir görünməlidir:

| Tətik | Qısayol |
|---|---|
| Maşının Bluetooth-u **ayrılanda (Disconnected)** | Parklanmanı başlat |
| Maşının Bluetooth-u **qoşulanda (Connected)** | Maşın qoşuldu |
| **1181**-dən **mesaj (Message)** gələndə | 1181 cavabı |

<details>
<summary>Biri görünmürsə (məsələn, köhnə iOS-da), onu əllə əlavə et</summary>

Həmin qısayolu aç → aşağıdakı axtarış qutusunun altında **Avtomatlaşdırma (Automation)** → cədvəldəki tətiyi seç → **İşə salmazdan əvvəl təsdiq (Confirm Before Run)** seçimini söndür.
</details>

İstəyə bağlı: Parametrlər (Settings) → Əlçatımlılıq (Accessibility) → Toxunma (Touch) → **Arxaya toxunma (Back Tap)** → İki dəfə toxunma (Double Tap) → **Parklanmanı başlat**.
Telefonun arxasına iki dəfə vurmaqla əllə də başlatmaq olur.

### 6. Bildirişləri qalıcı et (vacib)
Parametrlər (Settings) → Bildirişlər (Notifications) → **Scriptable** → Banner üslubu (Banner Style): **Qalıcı (Persistent)**.

Belə olanda «Bitirmisən?» sualı ekrandan özü itmir. Bildirişdəki düymələri görmək üçün bildirişi **basıb saxla** və ya aşağı çək.
Bu, iOS-un qaydasıdır, dəyişdirmək mümkün deyil.

### 7. Öz telefonunda sınaq
1. AzParking-i aç və zonalar siyahısı görünəndə **ekran şəkli (Screenshot)** çək.
2. Scriptable → Azparking → **Ekran şəkli ilə test et** → həmin şəkli seç.
3. Nəticədə ilk zonanın nömrəsini və məsafəni düzgün görməlisən, məsələn `P11200 · 407 m`.

Səhv oxuyursa, [issue aç](../../issues) və ekran şəklini əlavə et (xəritə hissəsini gizlət). Skript indiyədək yalnız bir iPhone
modelində (ekran eni 1170 px) sınanıb.

---

## Gündəlik istifadə

| Vəziyyət | Nə baş verir |
|---|---|
| Ödənişli zonada park etdin | SMS gedir → 1181 təsdiq edir → bildiriş: «Parklanma başladıldı» |
| Pulsuz dayanacaq, zona 100–300 m-də | «Ödənişli zonadasan?» bildirişi. Zonadasansa toxun → Mesajlar (Messages) açılır → **Göndər (Send)** |
| Telefon kilidli idi, başlatma yarıda qaldı | 2 dəqiqə sonra «Başladıla bilmədi» bildirişi. Kilidi aç, toxun → yenidən cəhd edir |
| Maşına qayıtdın | «Parklanma açıq görünür. Bitirmisən?» → **Bəli, bitirmişəm** / **Xeyr, SON göndər** |
| «Xeyr, SON göndər» | Mesajlar (Messages) `SON` mətni ilə açılır → **Göndər (Send)**. 1181 ödəniş SMS-i göndərəndə qeyd özü bağlanır |
| Tətbiqdən bitirdin | 1181-in ödəniş SMS-i gələndə skript bunu özü anlayır |
| Axşam açıq qaldı | 21:45 və 06:45 xatırlatmaları |

**Scriptable menyusu** (Scriptable → Azparking): son parklanmalar, 1181-dən gələn son cavablar, hadisə jurnalı,
açıq qeydi sıfırlamaq, tənzimləmələr.

---

## Məhdudiyyətlər (dürüst siyahı)

- **Kilidli telefon.** iOS kilidli telefonda başqa tətbiqi aça bilmir. Ona görə də telefon cibində kilidli olanda zona oxunmaya bilər.
  Bu halda 2 dəqiqə sonra bildiriş gəlir, kilidi açıb ona toxunmaq lazımdır.
- **Ekran oxuma.** Zona AzParking tətbiqinin ekranından oxunur. Tətbiqin dizaynı dəyişsə, skript də yenilənməlidir.
- **Parklanmanı bitirmək əllədir.** Avtomatik bitirmə yoxdur: Bluetooth hər ayrılanda bitirmək səhv olardı.
- **SMS düymələri.** iOS bildirişdən birbaşa SMS göndərməyə icazə vermir. Düymə Mesajlar (Messages) tətbiqini hazır mətnlə açır, **Göndər (Send)** düyməsinə sən basırsan.
- **Operatorlar.** Yalnız Bakcell-də sınanıb. Azercell və Nar-da 1181-in eyni işlədiyi gözlənilir, amma yoxlanmayıb.
- **Bir maşın.** Bir telefon üçün bir nömrə nəzərdə tutulub.

---

## Problemlər

| Problem | Yoxla |
|---|---|
| Heç nə olmur | Qısayolun yuxarısında **Avtomatlaşdırma (Automation)** açıqdırmı, **İşə salmazdan əvvəl təsdiq (Confirm Before Run)** söndürülübmü? Bluetooth cihazı öz maşınındırmı? |
| «Azparking tapılmadı» | Scriptable-da skriptin adı dəqiq `Azparking`-dirmi? |
| SMS getmir | Qısayolu kilidi açıq telefonda bir dəfə ▶ ilə işə sal və icazələri ver |
| 1181 cavabını görmür | «1181 cavabı» qısayolunda **Avtomatlaşdırma (Automation)** açıqdırmı? Scriptable → «1181-dən gələn son cavablar» |
| Səhv zona | Scriptable → «Ekran şəkli ilə test et» |
| Nə baş verdiyini bilmirəm | Scriptable → Azparking → **Hadisə jurnalı** |

---

## Tərtibatçılar üçün

```
Azparking.js           Scriptable skripti (hamısı bir faylda)
Azparking.scriptable   Eyni skript, Scriptable-a birbaşa idxal formatında
tests/run.mjs          Scriptable API-lərini təqlid edən Node testləri
test-images/           AzParking ekran şəkilləri (xəritə hissəsi silinib)
```

Qısayollar skripti Scriptable-ın **Run Script** addımı ilə JSON girişi verərək çağırır (`Input Type = Dictionary`):

| `mode` | Nə edir | Cavab (`action`) |
|---|---|---|
| `pre` | Pulsuz saat, təkrar başlatma yoxlaması | `go` / `skip` |
| `scan` | `{img: base64, w, h}` — ekran şəklində zona kartını tapır | `crop` (kəsiləcək zolaq) / `error` |
| `ocr` | `{text}` — zona nömrəsi və məsafə | `send` (`sms` ilə) / `far` / `skip` / `error` |
| `reply` | `{text}` — 1181 SMS-ini emal edir | `ok` / `ended` / `active` / `already` / `failed` / `unclear` |
| `connected` | Maşın qoşuldu: açıq parklanma varsa soruşur | `notified` / `none` |
| `stop` | SON istəndi (qeyd 1181 təsdiq edənə qədər açıq qalır) | `send` |
| `closed` | «Artıq bitirmişəm» — SMS-siz bağlayır | |
| `check`, `status` | Vəziyyət yoxlamaları | |

Məlumatlar iCloud Drive-da `Scriptable/azparking-data.json` faylında saxlanılır.

**Testlər** (Node 12+):
```bash
npm install
npm test
```

Kod şərhləri türkcədir. Tərcümə üçün PR-lar xoşdur 🙂

---

## Lisenziya
[MIT](LICENSE). AzParking adı və tətbiqi öz sahiblərinə məxsusdur. Bu layihə onlarla əlaqəli deyil.
