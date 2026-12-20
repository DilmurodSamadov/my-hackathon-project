# AssetGuard AI • MVP 1.0
**AI coder uchun mahsulot talablari va dasturiy arxitektura**  
Open Data Challenge 2026 · Davlat boshqaruvi · O‘zbekiston · 20.12.2026

## 01. Ish topshirig‘i

Ushbu hujjat asosida Ubuntu noutbukida ishlaydigan, o‘zbek tilidagi desktop web ilovani yarat. Hujjat mustaqil texnik topshiriq. Oldingi suhbat kerak emas. Tayyor natijada kod, SQLite bazasini yaratish va to‘ldirish skripti, testlar, namunaviy QR fayllar, ishga tushirish skripti va README bo‘lsin. Asosiy ekranlar bitta haqiqiy bazaga ulansin. Barcha ko‘rinadigan tugmalar ishlasin. Avval inventarizatsiya jarayonini boshidan oxirigacha ishlat, keyin qo‘shimcha funksiyalarni yakunla.

**Vazifa.** Buxgalter jihozni ro‘yxatga oladi, QR yorlig‘i chiqaradi, xonadagi buyumlarni tekshiradi, farqlarni topadi va tahrirlash uchun hisobot oladi. Namoyish 120 soniya, undan oldingi og‘zaki taqdimot 180 soniya. Mahsulotning asosiy natijasi — qaysi buyum tekshirilmaganini, oxirgi biriktirilgan xona va mas’ulni hamda tekshiruv tarixini darhol topish.

**Muammo dalili.** Kollej buxgalteri bilan suhbatda uzun inventar raqamlarini qo‘lda solishtirish, bir kishiga ko‘plab buyumlar biriktirilishi, xonalar pasporti va komissiya hisobotini tayyorlashdagi qiyinchiliklar tasvirlangan. TUIT va Sho‘rtan xodimlaridan qog‘oz ro‘yxatlar haqida qo‘shimcha kuzatuvlar olingan. Bular sifatli intervyu dalillari. Respublika bo‘yicha tarqalish, tejalgan pul yoki o‘g‘irlik darajasini isbotlamaydi. Demoda haqiqiy xodimlar va muassasalar haqida ayblov yoki xususiy ma’lumot ishlatma.

### Chegara va ustuvorlik

| Daraja | Talab |
|---|---|
| P0 • namoyish uchun | 6 sahifa, SQLite, qidiruv va filtr, jihoz qo‘shish, pasport, QR yaratish va PNG, kamera va fayldan o‘qish, qo‘lda qidirish, sessiya, farqlar, tarix, jonli grafiklar, Excel eksport, ochiq lotlar va manba, statistik xulosa, demo reset |
| P1 • v1 ni to‘ldirish | Excel import va xatolarni oldindan ko‘rish, QR va hisobot PDF, chop etish, CSV, ixtiyoriy AI matni, rasmlar |
| Keyingi versiya | Login, rollar, mobil/PWA, RFID, IoT, videokuzatuv, E-IMZO, OneID, rasmiy topshirish, hisobdan chiqarish komissiyasi, amortizatsiya hisobi, talab prognozi, vazirliklararo monitoring |

MVP bitta sintetik tashkilot, bitta lokal operator bilan ishlaydi. Mas’ul xodimlar katalogi saqlanadi. Akkauntlar yaratilmaydi. Hisobotni inson tekshiradi va o‘zi yuboradi. Avtomatik xarid, aybdor deb belgilash, jihozni balansdan chiqarish va vazirlikka yuborish funksiyalarini qo‘shma.

## 02. Dasturiy tuzilma

| Qatlam | Tanlov |
|---|---|
| Desktop | React, TypeScript, Vite, React Router, Tailwind CSS, shadcn/ui, Lucide React, Inter lokal font |
| Ma’lumot va grafiklar | TanStack Query, TanStack Table, Recharts |
| QR | html5-qrcode, Python qrcode va Pillow |
| Backend | Python 3.12, FastAPI, Pydantic, SQLAlchemy, Uvicorn |
| Saqlash | SQLite, bitta backend/assetguard.db, mahalliy rasm papkasi |
| Hisobot | OpenPyXL, ReportLab va o‘zbekcha belgilarni qamrab oluvchi lokal TTF |
| AI | Ixtiyoriy LLM adapter, kalit faqat backend muhitida |
| Test | pytest, FastAPI TestClient, frontend build va brauzerda demo tekshiruvi |

Modulli monolit. Development vaqtida Vite localhost:5173 orqali /api so‘rovlarini 127.0.0.1:8000 ga uzatadi. Demo uchun frontend build fayllarini FastAPI shu origin orqali beradi. API yo‘llarini SPA fallbackdan oldin ro‘yxatdan o‘tkaz. PostgreSQL, Docker, Nginx, tashqi CDN yoki internetga majburiy bog‘liqlik yo‘q. Faqat loopback manzilida ishga tushir.

~~~mermaid
flowchart TB
  U["Desktop brauzer"] --> UI["React • 6 sahifa"]
  UI -->|REST /api/v1| API["FastAPI"]
  API --> A["Reyestr va QR"]
  API --> B["Inventarizatsiya"]
  API --> C["Analitika va eksport"]
  A --> DB[("SQLite")]
  B --> DB
  C --> DB
  CSV["Manbali ochiq CSV"] --> DB
  C -->|Faqat agregatlar| AI["Ixtiyoriy AI xulosasi"]
  AI --> UI
~~~

### Kod joylashuvi

- frontend/src/pages/ — Dashboard, Assets, Inventory, Discrepancies, Analytics, Reports.
- frontend/src/components/ — ui, charts, tables, qr, AssetWizard, AssetDrawer, ScanDialog.
- frontend/src/layouts/, services/api.ts, types/, hooks/, App.tsx.
- backend/app/ — main.py, database.py, models.py, schemas.py.
- backend/app/routes/ — assets.py, inventory.py, dashboard.py, reports.py, analytics.py, purchases.py.
- backend/app/services/ — qr_service.py, inventory_service.py, excel_service.py, pdf_service.py, analytics_service.py, ai_service.py.
- backend/seed.py, backend/tests/, backend/requirements.txt, frontend/package-lock.json.
- data/demo_assets.csv, data/public_procurement.csv, data/demo_qr/, start.sh, reset_demo.sh, README.md, .env.example.

## 03. Interfeys va foydalanuvchi tajribasi

**Maqsad.** Birinchi marta kirgan buxgalter yo‘riqnomasiz asosiy ishni boshlasin. Barcha matnlar o‘zbek lotinida. Rasmiy, sokin uslub. Emoji, sticker, neon, shisha effekti, dekorativ gradient, ortiqcha animatsiya va chalg‘ituvchi fon bo‘lmasin. Davlat ramzlari va rasmiy tasdiq haqidagi asossiz belgilarni ishlatma.

| Element | Dizayn qiymati |
|---|---|
| Chap panel / asosiy amal / tanlangan fon | #102A43 / #175CD3 / #EFF6FF |
| Sahifa / kartochka / chegara | #F5F7FA / #FFFFFF / #E4E7EC |
| Matn / ikkinchi daraja | #182230 / #475467 |
| Tasdiq / xavf / ogohlantirish | #067647 / #B42318 / #B54708 |
| Shrift | Inter 14–16 px, sarlavha 24–28 px, KPI 28–32 px |
| O‘lcham | 8 px qadam, radius 8–12 px, sidebar 224 px, yuqori panel 64 px, tugma kamida 40 px |

1366×768 va 1920×1080 da tekshir. Umumiy sahifa yon tomonga surilmasin. Jadvalda mustahkam sarlavha, sahifalash, o‘ngga tekislangan summalar, 1 250 000 so‘m formati. Sana DD.MM.YYYY. Klaviatura fokusini ko‘rsat. Rang bilan birga matn ishlat. Yuklanish, bo‘sh natija, xato va qayta urinish holatlari bo‘lsin. Saqlash vaqtida takroriy bosishni blokla. Xatoda formani tozalama.

~~~mermaid
flowchart LR
  H["Bosh sahifa"] --> R["Jihozlar"]
  R --> F["Yangi jihoz"]
  F --> P["Pasport va QR"]
  H --> I["Inventarizatsiya"]
  I --> S["Skanerlash"]
  S --> I
  I --> D["Nomuvofiqliklar"]
  D --> P
  D --> T["Tahlil"]
  T --> E["Hisobotlar"]
~~~

Yuqori panelda tashkilot nomi, Demo belgisi, global qidiruv, sana va asosiy «+ Yangi jihoz» amali. Chap menyuda faqat quyidagi olti sahifa.

1. **Bosh sahifa** / — 4 KPI, faol sessiya nomi va progress, texnik holat, kategoriyalar, bo‘limlar, so‘nggi harakatlar va tekshiruv talab qiluvchi satrlar. Har bir raqam tegishli filtrga olib borsin. Umumiy reyestr va sessiya ko‘rsatkichlarini alohida nomla.
2. **Jihozlar** /assets — inventar raqami, nom, bo‘lim, xona, mas’ul, holat, qiymat. Nom, seriya yoki inventar raqami orqali qidirish. Kategoriya, bino, xona, bo‘lim, mas’ul, holat, xarid yili, summa oralig‘i, manba va sessiya natijasini birgalikda filtrlash. Saralash, filtrni tozalash, Excel import/eksport. Satr bosilganda o‘ng panelda pasport, QR, tahrirlash, biriktirish tarixi va oxirgi tekshiruv. Yopilganda qidiruv saqlansin.
3. **Inventarizatsiya** /inventory — sessiya yaratish, qamrov tanlash, mavjud sessiyani davom ettirish, katta «QR skanerlash» tugmasi, progress va oxirgi natijalar. Bir vaqtda bitta faol sessiya.
4. **Nomuvofiqliklar** /discrepancies — tur, xona va mas’ul bo‘yicha filtr, kutilgan va haqiqiy xona, oxirgi qayd, qoldiq qiymat, izoh, qayta tekshirish, topilganini qayd etish va kamomadni tasdiqlash. Ortiqcha jihozlarni alohida guruhla.
5. **Tahlil** /analytics — grafiklar, davlat xaridlari va «AI orqali tahlil qilish». Barcha grafiklarda ko‘rsatkich, birlik, davr, tooltip va bo‘sh holat.
6. **Hisobotlar** /reports — sessiya va tur tanlash, oldindan ko‘rish, izohni tahrirlash, XLSX, PDF, CSV, chop etish. Filtrlangan natija bilan fayldagi satrlar mos kelsin.

## 04. Jihozni ro‘yxatga olish va QR

Uch bosqichli forma. Yulduzchali maydonlar majburiy. «Orqaga» bosilganda ma’lumot saqlanadi. Har bir fizik birlik uchun bitta karta va QR.

| Bosqich | Maydonlar |
|---|---|
| 1. Jihoz | Nom*, kategoriya*, tur*, ishlab chiqaruvchi, model, texnika uchun seriya raqami*, inventar raqami* (avtomatik yoki mavjud), texnik holat*, rasm |
| 2. Moliya | Xarid sanasi, xarid va qoldiq qiymati, manba, shartnoma, lot, foydalanish va kafolat muddati oyda |
| 3. Joylashuv | Tashkilot*, bino*, qavat, bo‘lim*, xona*, moddiy javobgar*, bevosita foydalanuvchi, biriktirish sanasi*, izoh |

Manbalar — davlat budjeti, budjetdan tashqari mablag‘, grant, homiylik, boshqa. Noma’lum qiymatni NULL saqla. Manfiy summa va noto‘g‘ri sanani rad et. Inventar raqami noyob, seriya takrorlansa ogohlantir. Demo uchun «Namuna bilan to‘ldirish» tugmasi bor, saqlash baribir operator tasdig‘ida.

~~~mermaid
flowchart TD
  A["Saqlash va QR yaratish"] --> B{"Forma va raqam to‘g‘rimi?"}
  B -->|Yo‘q| C["Maydon yonida xato"]
  C --> A
  B -->|Ha| D["UUID v4 va inventar raqami"]
  D --> E["Bir tranzaksiyada jihoz va tarix"]
  E --> F["AG:UUID dan QR"]
  F --> G["Pasport va yorliq"]
  G --> H["PNG, PDF yoki chop etish"]
~~~

QR namunasi — `AG:550e8400-e29b-41d4-a716-446655440000`. QR ichida ism, narx yoki xona yo‘q. UUID o‘zgarmaydi. Yangi joylashuv va mas’ul bazadan o‘qiladi. Yorliqda tashkilot, nom, inventar raqami, QR va qisqa identifikator bo‘lsin. Oq fonda qora, atrofida kamida 4 modul oq chegara. QR chizishda xato bo‘lsa mavjud kartadan tikla, yangi aktiv yaratma.

**Taqdimotchi uchun izoh.** «Jihoz kelganda buxgalter uning seriya raqamini, xarid hujjatini, joylashuvini va kimga biriktirilganini qayd etadi. Tizim bir martalik noyob identifikator yaratib, uni QR yorlig‘iga yozadi. Xona almashsa ham shu yorliq ishlaydi. Tekshiruvchi QR orqali kartani topib, buyum va seriya raqamini solishtiradi, so‘ng tasdiqlaydi.» QR nusxalanishi mumkin. Skanerning o‘zi mulkning haqiqiyligini kafolatlamaydi.

## 05. Inventarizatsiya qoidalari

Sessiya nomi, sana, qamrov (barcha, bo‘lim yoki xona) va izohni saqla. Startda bir tranzaksiyada aktivlar, raqamlar, nomlar, mas’ullar, qiymatlar va xonalar nusxasini inventory_items ga yoz. Keyingi tahrirlar bu nusxani o‘zgartirmaydi. Yangi jihoz reyestrga kiradi, faol sessiyaning maxrajiga kirmaydi.

~~~mermaid
sequenceDiagram
  actor X as Xodim
  participant U as Brauzer
  participant A as FastAPI
  participant D as SQLite
  X->>U: Xona va QR yoki inventar raqami
  U->>A: resolve
  A->>D: Jihoz va sessiya nusxasini topish
  A-->>U: Karta va kutilgan xona
  X->>U: Seriya va holatni tekshirib tasdiqlash
  U->>A: scan + request_id
  A->>D: Natija, tarix va scan bir tranzaksiyada
  A-->>U: Natija va progress
  U-->>X: Holat va keyingi skan
~~~

Kamera ruxsati rad etilsa fayl va qo‘lda kiritish mavjud. Kod o‘qilganda kamerani vaqtincha to‘xtat. Modal yopilganda kamera oqimini to‘xtat. Kartani ko‘rish sanoqni o‘zgartirmaydi. Noma’lum kod bilan o‘z-o‘zidan yangi aktiv ochilmasin. Noto‘g‘ri format va bazada yo‘q UUID uchun alohida xabarlar ber.

~~~mermaid
stateDiagram-v2
  [*] --> UNVERIFIED
  UNVERIFIED --> VERIFIED: Xona mos
  UNVERIFIED --> MISPLACED: Boshqa xona
  UNVERIFIED --> UNDER_REVIEW: Qo‘shimcha tekshiruv
  UNDER_REVIEW --> VERIFIED: Topildi
  UNDER_REVIEW --> MISPLACED: Boshqa joyda topildi
  UNDER_REVIEW --> MISSING: Izoh va aniq tasdiq
  MISSING --> UNDER_REVIEW: Yopishdan oldin izohli qayta ko‘rish
  MISPLACED --> VERIFIED: Joyiga qaytarildi
~~~

| Holat | Ekrandagi ma’no |
|---|---|
| UNVERIFIED | Tekshirilmagan, kulrang |
| VERIFIED | Joyida tasdiqlangan, yashil |
| MISPLACED | Boshqa xonada ko‘rilgan, sariq. Reyestrdagi xona avtomatik o‘zgarmaydi |
| UNDER_REVIEW | Qo‘shimcha tekshiruvda, sariq |
| MISSING | Qo‘lda tasdiqlangan kamomad, qizil |
| EXTRA | Qamrovdan tashqaridagi buyum, ko‘k. Alohida qayd |

Texnik holatlar — yangi, ishlaydi, ta’mirtalab, ta’mirda, yaroqsiz. Ular tekshiruv natijasidan mustaqil. Masalan, ta’mirtalab printer joyida tasdiqlanishi mumkin.

Sessiya OPEN → REVIEW → CLOSED. REVIEW bosqichida qayta tekshirish va izohli qarorlar mavjud. Yopishda qolgan tekshirilmaganlarni ko‘rsat, tasdiq so‘ra, kamomadga aylantirma. CLOSED faqat o‘qiladi. Takroriy QR avvalgi natijani ko‘rsatadi. Ongli qayta tekshiruv sababini tarixda saqla.

## 06. SQLite shartnomasi

Quyidagi 9 jadval MVP yadrosi. Har bir ulanish uchun PRAGMA foreign_keys=ON. UUID va lotlar TEXT, pullar INTEGER so‘m, vaqt UTC ISO 8601, ekranda Asia/Tashkent. Sanalar YYYY-MM-DD. PK id, FK lar ORMda aniq belgilansin. Raqamlar boshidagi nollarni saqla.

| Jadval | Ustunlar va cheklovlar |
|---|---|
| employees | id, full_name, position, department |
| locations | id, organization, building, floor, department, room, UNIQUE(organization,building,room,department) |
| categories | id, name UNIQUE |
| open_data_purchases | id, buyer_stir, lot_no UNIQUE, subject, contract_date, initial_uzs, paid_uzs, funding, source_url |
| assets | id UUID PK (QR identifikatori), inventory_no UNIQUE, name, type, category_id, manufacturer, model, serial_no, condition, image_path, purchase_date, cost_uzs, residual_uzs, funding, contract_no, purchase_id nullable, useful_months, warranty_months, location_id, responsible_id, user_employee_id nullable, assigned_on, note, created_at, updated_at |
| inventory_sessions | id, name, scope_json, state, started_at, closed_at, note |
| inventory_items | id, session_id, asset_id, snapshot_json, expected_location_id, observed_location_id, responsible_id, residual_uzs, status, observed_condition, checked_at, note, UNIQUE(session_id,asset_id) |
| inventory_scans | id, request_id UNIQUE, session_id, asset_id nullable, raw_code, method, observed_location_id, result, scanned_at, note |
| asset_history | id, asset_id, session_id nullable, action, before_json, after_json, reason, created_at |

~~~mermaid
erDiagram
  CATEGORIES ||--o{ ASSETS : category
  EMPLOYEES ||--o{ ASSETS : responsible
  EMPLOYEES o|--o{ ASSETS : uses
  LOCATIONS ||--o{ ASSETS : current
  OPEN_DATA_PURCHASES o|--o{ ASSETS : purchase
  ASSETS ||--o{ ASSET_HISTORY : events
  ASSETS ||--o{ INVENTORY_ITEMS : snapshot
  INVENTORY_SESSIONS ||--o{ INVENTORY_ITEMS : expects
  INVENTORY_SESSIONS ||--o{ INVENTORY_SCANS : scans
  ASSETS o|--o{ INVENTORY_SCANS : identified
~~~

Indekslar — assets(serial_no), assets(location_id), assets(responsible_id), inventory_items(session_id,status), inventory_scans(session_id,raw_code), asset_history(asset_id,created_at). Bir vaqtning o‘zida ikki marta tasdiqlashga qarshi tranzaksiya va request_id ishlat. EXTRA qaydini sessiya va normallashtirilgan kod bo‘yicha bir marta sana. Operator akkaunti yo‘qligi sabab tarixda «Demo operator» ko‘rsatiladi. Bu yuridik imzo emas.

## 07. API shartnomasi

Barcha yo‘llar /api/v1 prefiksi bilan. JSON UTF-8. Ro‘yxatlar uchun items, total, page, page_size. Xato uchun code, message, field. 404 topilmadi, 409 takrorlanish yoki holat ziddiyati, 422 forma xatosi. Yuklashlar multipart, eksportlar fayl oqimi.

| Method | Yo‘l | Natija |
|---|---|---|
| GET | /dashboard?session_id=… | Reyestr va sessiya KPI, progress, oxirgi harakatlar |
| GET | /lookups | Xodim, kategoriya, joylashuv va manbalar |
| GET, POST | /assets | Filtrlangan ro‘yxat yoki yangi karta |
| GET, PATCH | /assets/{id} | Karta, tahrir va tarix yozuvi |
| GET | /assets/{id}/history | Vaqt bo‘yicha o‘zgarishlar |
| GET | /assets/{id}/qr?format=png | PNG yoki PDF |
| POST | /assets/import?preview=true | Avval tekshir, keyin preview=false bilan tasdiqla |
| GET, POST | /sessions | Sessiyalar yoki snapshot bilan yangi OPEN |
| GET | /sessions/{id} | Progress, holat va qamrov |
| POST | /sessions/{id}/resolve | Kodni topish, yozuvsiz |
| POST | /sessions/{id}/scan | Tasdiqlangan kuzatuv |
| GET | /sessions/{id}/discrepancies | Filtrlangan farqlar |
| PATCH | /sessions/{id}/items/{item_id} | Izohli qayta ko‘rish yoki qaror |
| POST | /sessions/{id}/review, /sessions/{id}/close | Bosqich almashtirish |
| GET | /analytics, /purchases | Grafiklar, manbali lotlar |
| POST | /analysis | mode = ai yoki statistics, summary va metrics |
| GET | /reports?session_id=…&type=…&format=xlsx | preview, xlsx, csv yoki pdf |

**Scan misoli** — demo sessiyada 97 ta tasdiqlangan buyumdan keyin 98-buyum skanerlanadi.

~~~json
{
  "request_id": "880b6c66-5452-49c2-a6dd-a46cb9bdb3d3",
  "method": "camera",
  "raw_code": "AG:550e8400-e29b-41d4-a716-446655440000",
  "observed_location_id": 3,
  "condition": "WORKING",
  "confirmed": true
}
~~~

~~~json
{"status":"VERIFIED","duplicate":false,"expected":100,"seen":98,"unverified":2,"progress_pct":98}
~~~

Har bir muvaffaqiyatli yozuvdan keyin dashboard, assets, sessiya, farqlar, hisobot va tahlil keshini yangila. Sahifani qo‘lda yangilash talab qilinmasin.

## 08. Statistika, grafiklar va hisobotlar

- N = sessiya nusxasidagi qatorlar soni. Ko‘rilgan = VERIFIED + MISPLACED. Jismoniy qamrov = 100 × ko‘rilgan / N. N nol bo‘lsa «Ma’lumot yo‘q». EXTRA maxrajga ham suratga ham kirmaydi.
- Tekshirilmagan = UNVERIFIED. UNDER_REVIEW va MISSING alohida. N beshta asosiy holat yig‘indisiga teng. Skanlar sonini jihozlar soni deb olma.
- Balans ko‘rsatkichi uchun qoldiq qiymatlar yig‘indisini «Jami qoldiq qiymati» deb nomla. Kamomad summasiga faqat MISSING holatdagi snapshot qoldiq qiymatlari kiradi. Noma’lum qiymatlar sonini alohida chiqar. Bu buxgalteriya zarari bo‘yicha yakuniy hukm emas.

~~~sql
SELECT COUNT(*) AS expected,
       COUNT(CASE WHEN status IN ('VERIFIED','MISPLACED') THEN 1 END) AS seen,
       COUNT(CASE WHEN status='UNVERIFIED' THEN 1 END) AS unverified,
       COUNT(CASE WHEN status='MISSING' THEN 1 END) AS missing,
       SUM(CASE WHEN status='MISSING' THEN residual_uzs END) AS known_missing_uzs,
       COUNT(CASE WHEN status='MISSING' AND residual_uzs IS NULL THEN 1 END) AS missing_unknown
FROM inventory_items WHERE session_id=:session_id;
~~~

| Vizual | Guruh / o‘lchov | Bosilganda |
|---|---|---|
| Halqali diagramma | Kategoriya, jihoz soni | Filtrlangan reyestr |
| Ustunlar | Bo‘lim, qoldiq qiymati | Bo‘lim jihozlari |
| Progress | Sessiya, ko‘rilgan / N | Tekshiruv |
| Chiziq | Xarid yili, xarid summasi | Yil bo‘yicha ro‘yxat |
| Halqali diagramma | Texnik holat, soni | Tegishli jihozlar |
| Gorizontal ustun | Snapshot bo‘limi, MISSING soni | Kamomadlar |
| Ustunlar | Moliyalashtirish manbasi, xarid summasi | Manba filtri |

Quyidagi ikki grafik faqat dizayn va demo nazorat namunasi. Frontend qiymatlarni API orqali oladi.

~~~mermaid
pie showData
  title 100 jihozli sessiya • skandan keyin
  "Ko‘rilgan" : 98
  "Tekshirilmagan" : 2
~~~

~~~mermaid
xychart-beta
  title "Demo reyestri • boshlang‘ich toifalar"
  x-axis ["Kompyuter", "Printer", "Mebel", "Tarmoq", "Boshqa"]
  y-axis "Dona" 0 --> 50
  bar [40, 15, 25, 10, 10]
~~~

Hisobot turlari — umumiy inventarizatsiya, tekshirilmaganlar, tasdiqlangan kamomad, mas’ullar, texnik holat, bo‘limlar va qiymatlar. Faylda tashkilot, sana, sessiya, filtrlar, raqam, nom, xona, mas’ul, holat, qiymat, izoh va jami bo‘lsin. Ochiq sessiyada «Dastlabki natija» belgisi. Excel importida inventar raqami, nom, kategoriya, joylashuv va mas’ulni tekshir. Muammoli satrlarni raqami bilan qaytar. Tasdiqsiz yozma.

## 09. Ochiq ma’lumot va AI

[Hukumat portali • Amalga oshirilgan davlat xaridlari, PDF](https://api-portal.gov.uz/uploads/199/2025/08/20/1af1ee98-e908-41bd-44ce-64607350e80c_media_.pdf)

Quyidagi ikki satr rasmiy hisobotdan. Narx ustunlari ming so‘mdan so‘mga o‘tkazilgan. PDFdagi «10» yetkazib berish muddati. Uni noutbuk soni deb olma. Quyidagi CSV importida source_url ga yuqoridagi havolani qo‘sh.

~~~csv
buyer_stir,lot_no,subject,contract_date,initial_uzs,paid_uzs,funding
201212670,252010084152351,Noutbuk,2025-02-09,15000000,6990000,MIBdan ajratma
201212670,252010084177422,Noutbuk,2025-02-13,20000000,10990000,MIBdan ajratma
~~~

«Davlat xaridlari»da bu ikki lotning boshlang‘ich qiymati 35 000 000 so‘m, amalga oshirilgan qiymati 17 980 000 so‘m. Farq 17 020 000 so‘m. Buni platforma tejagan mablag‘ deb ko‘rsatma. Lotlar bo‘yicha boshlang‘ich va yakuniy qiymatni yonma-yon chiz. Manbani ochish va lot raqamidan reyestrga o‘tish bo‘lsin. Demo aktiviga lot bog‘lansa «Shartli bog‘lanish» deb belgilansin. Real xaridor va demo universitetni tenglashtirma. Bir lot bir necha aktivga bog‘lansa summani takroran qo‘shma. Birlik narxi yoki yetishmovchilikni miqdor hujjatisiz hisoblama.

**AI xulosasi.** Backend hisoblagan agregatlar bilan uch bo‘limli o‘zbekcha matn yarat — natija, tekshiriladigan holat, keyingi amal. Ism, xona, serial va fayllarni modelga uzatma. Raqam manbasi ko‘rinib tursin. Modelga SQL yoki bazaga yozish vakolati berma. Kalit yo‘q, internet uzilgan, 5 soniya o‘tgan yoki natija yaroqsiz bo‘lsa «Statistik xulosa»ga qayt. Masalan, «100 ta jihozdan 98 tasi ko‘rildi. 2 tasi hali tekshirilmagan. Ularning oxirgi xonasi va biriktirish tarixini ko‘rib chiqing». AI natijasini saqlash yoki yuborish operator ixtiyorida.

## 10. Demo ma’lumotlari va sahna rejasi

Seed takrorlanuvchi bo‘lsin. «Demo universitet» uchun 100 aktiv, 3 bino, kamida 5 bo‘lim, 10 xona, 12 fiktiv xodim, turli yillar va moliya manbalari. Boshlang‘ich toifalar yuqoridagi grafik bilan mos. INV-001 dan INV-097 gacha VERIFIED. INV-098, INV-099, INV-100 UNVERIFIED. INV-098 uchun yuqoridagi JSONdagi jihoz UUID va 3-xonani (location_id=3) ishlat. Uning QR faylini oldindan tayyorla. INV-099 va INV-100 turli mas’ullarga tegishli bo‘lsin. Kamomad va noto‘g‘ri xona misollarini oldingi yopilgan alohida sessiyada ko‘rsat. Demo reset faqat demo belgili bazada va alohida buyruq bilan ishlasin. Oddiy start ma’lumotlarni o‘chirmasin.

### 180 soniya taqdimot

| Vaqt | Mazmun |
|---|---|
| 0–30 | Xonadagi aktivlarni qog‘oz bilan solishtirish, mas’ulga dalil va rahbarga tezkor natija kerakligi |
| 30–60 | Intervyulardagi ish jarayoni, elektron hisob bilan jismoniy tekshiruv orasidagi uzilish |
| 60–100 | Uch bosqichli kirim, noyob QR, pasport, xona va mas’ul tarixi. 04-bo‘limdagi izohni ishlat |
| 100–135 | Sessiya, nomuvofiqlik, xodim izohi va hisobot. Yakuniy qaror vakolatli xodimda |
| 135–160 | Ochiq lotlar, ichki reyestr va AI xulosasining chegaralari |
| 160–180 | Keyingi pilot, rollar, xavfsizlik. Demo savoli — qaysi ikki buyum hali tekshirilmagan? |

### 120 soniya jonli demo

| Vaqt | Amal | Kutiladigan natija |
|---|---|---|
| 0–15 | Bosh sahifa | 100 ta aktiv, 97/100 |
| 15–35 | Namuna bilan yangi noutbuk kiritish | INV-101, reyestr 101, faol sessiya 100 |
| 35–45 | Yangi QR va pasportni ko‘rsatish | PNG chiqarish, identifikatorni tushuntirish |
| 45–65 | Faol sessiyadagi oldindan yorliqlangan INV-098 ni skanerlash | Karta va seriyani solishtirib tasdiqlash |
| 65–80 | Progressni ko‘rsatish | 98/100, 2 tekshirilmagan |
| 80–95 | Farqlarni ochish | INV-099 va INV-100, xona va mas’ullar |
| 95–110 | Ochiq lotlar va tahlil | Manbali xaridlar, AI yoki aniq belgilangan statistik xulosa |
| 110–120 | Tekshirilmaganlar XLSX fayli | 2 ma’lumot satri va sarlavha |

**Muhim.** Yangi INV-101 kodini eski sessiya progressini oshirish uchun ishlatma. U keyingi sessiyaga kiradi. Kamera ishlamasa INV-098.png ishlat. Oldindan chop etilgan yorliq resetdan keyin ham mos bo‘lsin.

## 11. Qabul mezonlari va topshirish

| ID | Sinov | Kutiladigan xatti-harakat |
|---|---|---|
| T01 | Toza o‘rnatish, keyin qayta start | Demo bir marta yaratiladi, keyingi startda yozuvlar saqlanadi |
| T02 | Yangi karta va qayta QR | Bir xil UUID, bir xil QR, bitta aktiv |
| T03 | Takror inventar raqami | 409, foydalanuvchi kiritgan matn qoladi |
| T04 | Mas’ul va xona o‘zgartirish | Tarixda eski/yangi qiymatlar, avvalgi snapshot o‘zgarmaydi |
| T05 | QR ko‘rish, tasdiqlash, takror skan | 97 → 97 → 98 → 98 |
| T06 | Boshqa xonada skan | MISPLACED, kutilgan va kuzatilgan xona saqlanadi |
| T07 | Boshqa sessiyadagi jihoz yoki noma’lum kod | EXTRA alohida, maxraj va ko‘rilganlar o‘zgarmaydi |
| T08 | Tekshirilmaganlar bilan yakunlash | Avtomatik kamomad yo‘q, yopiq sessiyaga yozish rad etiladi |
| T09 | Qo‘lda kamomad tasdig‘i | Sabab talab etiladi, faqat tasdiqlangan summa qo‘shiladi |
| T10 | Nol aktiv yoki qiymat yo‘q | Nolga bo‘lish va noto‘g‘ri jami yo‘q |
| T11 | Kamera va internet o‘chirilgan | QR fayli, qo‘lda qidiruv, SQL, eksport va statistik xulosa ishlaydi |
| T12 | Filtrli eksport | Ekran va fayl satrlari teng, o‘zbekcha harflar buzilmaydi |
| T13 | Lotni ikki kartaga biriktirish | Jami xarid 17 980 000 so‘mligicha qoladi |
| T14 | 1366×768 ekran | Asosiy amal ko‘rinadi, modal tugmalari va jadvalga yetib boriladi |
| T15 | Demo qayta tiklash | 97/100, INV-098 yorlig‘i o‘qiladi, takror namoyish ishlaydi |

**Ish taqsimoti.** Birinchi dasturchi SQLite, seed, QR, sessiya, API, XLSX va testlar bilan ishlaydi. Ikkinchi dasturchi dizayn, olti ekran, forma, skaner, grafiklar va demo oqimini bajaradi. Avval API javoblarini kelishib oling. Vaqt taqsimoti uchun mo‘ljal — UI/UX 30%, reyestr 20%, QR va inventarizatsiya 25%, grafiklar 10%, ochiq ma’lumot 5%, hisobot 5%, AI 5%.

**Topshirish.** README da Ubuntu uchun birinchi o‘rnatish, ./start.sh, demo URL, ./reset_demo.sh, kamera ruxsati, AI sozlamasi, testlar va cheklovlarni yoz. Frontend build, pytest va ikki daqiqalik oqimni tekshir. Ishlagan, tekshirilmagan va keyinga qolgan funksiyalarni aniq sanab ber. Demo uchun haqiqiy xodim yoki maxfiy davlat ma’lumotlarini yuklama.

**Pilotda o‘lchanadigan natijalar.** 100 ta jihozga ketgan odam-daqiqa, hisobot tayyorlash vaqti, qayta tekshiruvlar soni va nomuvofiqlikni yopish muddati. Tejamkorlik yoki aniqlik foizini pilot natijalaridan keyin e’lon qilish kerak.
