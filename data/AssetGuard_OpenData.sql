-- AssetGuard AI | SQLite | UTF-8 | 2 rasmiy PDF, 9 lot. Summalar butun so‘mda.
-- Avval bazaning zaxira nusxasini oling. SQL muharririda butun faylni bajaring.
-- Mustaqil jadval va grafiklar uchun 2 ta VIEW. Eski reyestrga yozmaydi.
-- A: jami qiymat ming so‘mdan, birlik narxi so‘mdan olingan.
-- B: ikkala summa ming so‘mdan o‘girilgan. 10 = yetkazish muddati, miqdor noma’lum.
-- NULL = hujjatda ko‘rsatilmagan. Ayrim mahsulot nomlari o‘zbekchalashtirildi.
SAVEPOINT ag_import_9;
CREATE TABLE IF NOT EXISTS ag_public_lots_v1 (
 lot_no TEXT PRIMARY KEY NOT NULL, subject TEXT NOT NULL, unit TEXT NOT NULL,
 quantity INTEGER CHECK(quantity>0), unit_uzs INTEGER CHECK(unit_uzs>=0),
 initial_uzs INTEGER CHECK(initial_uzs>=0), paid_uzs INTEGER NOT NULL CHECK(paid_uzs>=0),
 buyer_stir TEXT, supplier_stir TEXT, supplier_name TEXT, contract_date TEXT,
 funding TEXT, source_id TEXT NOT NULL, source_url TEXT NOT NULL,
 CHECK(quantity*unit_uzs=paid_uzs)
);
WITH a(lot,item,u,n,price,total,stir,supplier) AS (VALUES
 ('25311008002097','Mototsikl','dona',6,22500000,135000000,'200610754','ELXOLDING ILMIY ISHLAB-CHIQARISH BIRLASHMASI MCHJ'),
 ('251100663656382','Ekskavator','dona',41,1174600000,48158600000,'307894694','SANY AUTOMOBILE MANUFACTURING CENTRAL ASIA MCHJ'),
 ('25311008033609','Noutbuk','dona',2,9200000,18400000,'309192150','CHARTAK NEW BREND MCHJ'),
 ('25311008010074','Kompyuter','komplekt',3,8050000,24150000,'306048702','TERABYTE XK'))
INSERT INTO ag_public_lots_v1(lot_no,subject,unit,quantity,unit_uzs,paid_uzs,supplier_stir,supplier_name,funding,source_id,source_url)
SELECT lot,item,u,n,price,total,stir,supplier,'Budjetdan tashqari jamg‘arma mablag‘lari','A',
'https://api-portal.gov.uz/uploads/25/2025/05/06/3332436e-1ef0-3bbe-62af-c87a0619e818_media_.pdf'
FROM a WHERE true ON CONFLICT(lot_no) DO NOTHING;

WITH b(lot,item,dt,stir,start_price,total) AS (VALUES
 ('252010084050132','Maishiy tikuv mashinalari','2025-01-25','309103315',5500000,3839000),
 ('252010084143667','Payvandlash apparati','2025-02-09','306467506',4000000,1080000),
 ('252010084143690','Monoblok','2025-02-09','310436962',6000000,3978000),
 ('252010084152351','Noutbuk','2025-02-09','311809425',15000000,6990000),
 ('252010084177422','Noutbuk','2025-02-13','311864121',20000000,10990000))
INSERT INTO ag_public_lots_v1(lot_no,subject,unit,contract_date,supplier_stir,initial_uzs,paid_uzs,buyer_stir,funding,source_id,source_url)
SELECT lot,item,'dona',dt,stir,start_price,total,'201212670','MIBdan ajratma','B',
'https://api-portal.gov.uz/uploads/199/2025/08/20/1af1ee98-e908-41bd-44ce-64607350e80c_media_.pdf'
FROM b WHERE true ON CONFLICT(lot_no) DO NOTHING;

-- Grafik: 5 lot, har birida 2 ustun. Farq AssetGuard tejalishi emas.
CREATE VIEW IF NOT EXISTS ag_price_chart_v1 AS
 SELECT lot_no,subject || ' ' || substr(lot_no,-6) AS label,initial_uzs,paid_uzs,
 initial_uzs-paid_uzs AS difference_uzs,source_url FROM ag_public_lots_v1
 WHERE source_id='B' AND initial_uzs IS NOT NULL;
-- Jihoz kirimi uchun ko‘rib chiqish. Yetkazilganlik dalili emas.
CREATE VIEW IF NOT EXISTS ag_quantity_v1 AS
 SELECT lot_no,subject,quantity,unit,unit_uzs,paid_uzs,supplier_name,source_url
 FROM ag_public_lots_v1 WHERE quantity IS NOT NULL;
RELEASE ag_import_9;
SELECT * FROM ag_price_chart_v1 ORDER BY lot_no;
SELECT * FROM ag_quantity_v1 ORDER BY lot_no;
SELECT COUNT(*) AS lot_count, SUM(paid_uzs) AS total_uzs FROM ag_public_lots_v1;
