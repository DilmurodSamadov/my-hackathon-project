# AssetGuard AI • MVP 1.0

**Open Data Challenge 2026 · Davlat boshqaruvi · O‘zbekiston**

Ubuntu noutbukida lokal ishlaydigan, o‘zbek lotinidagi desktop web ilova. Buxgalter jihozni ro‘yxatga oladi, noyob `AG:UUID` QR yorlig‘i chiqaradi, xonadagi buyumlarni tekshiradi, farqlarni topadi va tahrirlash uchun hisobot (XLSX, PDF, CSV) oladi.

> **Muhim chegaralar:** Ilova bitta sintetik tashkilot (`Demo universitet`) va bitta lokal operator (`Demo operator`) bilan ishlaydi. Akkaunt/login, rollar, mobil/PWA, RFID, IoT, videokuzatuv, E-IMZO, OneID, avtomatik xarid, aybdor deb belgilash, balansdan chiqarish va vazirlikka yuborish funksiyalari kiritilmagan.

---

## 1. Birinchi o‘rnatish (Ubuntu)

Talab qilinadigan dasturlar: **Python 3.12**, **Node.js** (npm bilan). Internet faqat birinchi marta kutubxonalarni o‘rnatish uchun kerak; undan keyin ilova to‘liq oflayn va loopback (`127.0.0.1`) manzilida ishlaydi.

### Backend
```bash
python3.12 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
```

### Frontend
```bash
cd frontend
npm install
npm run build
cd ..
```

---

## 2. Ishga tushirish

```bash
chmod +x start.sh reset_demo.sh
./start.sh
```

- **Demo URL:** `http://127.0.0.1:8000`
- **API hujjati:** `http://127.0.0.1:8000/docs`
- **Development rejimi (ixtiyoriy):**
  - Terminal 1: `backend/.venv/bin/uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload`
  - Terminal 2: `cd frontend && npm run dev` (`http://127.0.0.1:5173`)

Oddiy `./start.sh` mavjud bazani **o‘chirmaydi**; demo ma’lumotlar faqat baza bo‘sh bo‘lganda bir marta yaratiladi (`T01`).

---

## 3. Demo bazani qayta tiklash (`reset_demo.sh`)

```bash
./reset_demo.sh
```

- Faqat demo belgili bazada (`PRAGMA user_version = 202601` va `Demo universitet`) ishlaydi.
- Reyestrni **100 aktiv** (Kompyuter 40, Printer 15, Mebel 25, Tarmoq 10, Boshqa 10) va faol sessiyani **97/100** (`INV-001`–`INV-097` `VERIFIED`, `INV-098`–`INV-100` `UNVERIFIED`) holatiga qaytaradi.
- `INV-098` uchun oldindan tayyor QR fayli: `data/demo_qr/INV-098.png` va `data/demo_qr/INV-098_label.png` (UUID: `550e8400-e29b-41d4-a716-446655440000`, `location_id=3`, `305-xona`).

---

## 4. Kamera ruxsati va oflayn skanerlash

- Brauzerda `http://127.0.0.1:8000` (localhost) xavfsiz origin hisoblanadi va veb-kameraga ruxsat so‘rashi mumkin.
- Kamera ruxsati rad etilsa yoki kamera mavjud bo‘lmasa, skanerlash modalidagi **«Fayl»** bo‘limidan `data/demo_qr/INV-098.png` faylini yuklang yoki **«Qo‘lda»** bo‘limiga `INV-098` / `AG:550e8400-e29b-41d4-a716-446655440000` kiriting.

---

## 5. Ixtiyoriy AI sozlamasi

`.env.example` faylidan `.env` nusxa oling. `LLM_API_KEY` va `LLM_API_URL` kiritilmasa, internet uzilgan bo‘lsa yoki javob 5 soniyadan oshsa, tizim avtomatik **«Statistik xulosa»** rejimiga qaytadi. Tashqi modelga ism, xona, seriya raqami va fayllar yuborilmaydi — faqat agregat sonlar uzatiladi.

---

## 6. Testlar

```bash
backend/.venv/bin/pytest -v backend/tests/test_api.py
cd frontend && npm run build
```

Backend testlari (`T01`–`T09`, `T11`–`T13`, import preview va validation) alohida vaqtinchalik SQLite bazasida bajariladi.

---

## 7. Ochiq ma’lumotlar manbasi

- **Manba:** [Hukumat portali • Amalga oshirilgan davlat xaridlari (PDF)](https://api-portal.gov.uz/uploads/199/2025/08/20/1af1ee98-e908-41bd-44ce-64607350e80c_media_.pdf)
- **CSV:** `data/public_procurement.csv` (2 lot: `252010084152351` va `252010084177422`; boshlang‘ich jami 35 000 000 so‘m, amalga oshirilgan jami 17 980 000 so‘m, farq 17 020 000 so‘m).
- Farq platforma tejagan mablag‘ deb ko‘rsatilmaydi. Demo aktivga bog‘lanish «Shartli bog‘lanish» deb belgilanadi va bitta lot bir nechta aktivga bog‘lansa ham summa takroran qo‘shilmaydi.

---

## 8. Bajarilgan funksiyalar va cheklovlar

- **Bajarildi (P0 va P1):** 6 sahifa, SQLite 9 jadval + 6 indeks, qidiruv va birgalikda filtrlash, 3 bosqichli jihoz qo‘shish + «Namuna bilan to‘ldirish», pasport paneli va tahrirlash tarixi, `AG:UUID` QR yaratish (PNG, yorliq PNG, PDF, chop etish), rasm yuklash, kamera/fayl/qo‘lda skanerlash, snapshot asosidagi sessiyalar (`OPEN → REVIEW → CLOSED`), `MISPLACED`/`UNDER_REVIEW`/`MISSING`/`EXTRA`, 7 ta jonli grafik, ochiq lotlar, statistik xulosa + ixtiyoriy AI adapter, hisobotlar (`preview`, `XLSX`, `PDF`, `CSV`, chop etish), Excel/CSV import preview, demo reset, testlar.
- **Cheklovlar / Keyingi versiya:** Login va rollar yo‘q; tarixda yuridik imzo emas, «Demo operator» ko‘rsatiladi; demo uchun haqiqiy xodim yoki maxfiy davlat ma’lumotlari yuklanmasligi kerak.
