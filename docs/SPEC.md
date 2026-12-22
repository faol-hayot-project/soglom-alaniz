# «Sog'lom turmush tarzi» — To'liq mahsulot va metodologik spetsifikatsiya (SPEC)

> **Hujjat maqomi:** Versiya `1.0.0` (Mualliflik metodikasi qoralamasi — pilot tadqiqot va ekspert validatsiyasini talab qiladi).  
> **Yagona manba (Single Source of Truth):** Ushbu hujjat savollar, javob variantlari, ballar, chegaralar, UI matnlari, statistik gipotezalar va yakuniy talablar uchun yagona rasmiy manba hisoblanadi.

---

## 1. Loyiha maqsadi va umumiy kontseptsiya

**Platforma nomi:** «Sog'lom turmush tarzi» (O'zbekiston aholisi uchun raqamli diagnostika, shaxsiylashtirilgan tavsiya va ilmiy monitoring platformasi)  
**Bosh sahifa shiori:** **«Sog'lom turmush tarzi — sog'lom kelajak sari qadam!»**  
**Interfeys tili:** O'zbek tili (lotin yozuvi)  
**Ranglar tizimi:** Yashil (`#15803D` / `#16A34A` asosiy sog'lomlik aksenti), Oq (`#FFFFFF` / `#F8FAFC` toza fon), Ko'k (`#1D4ED8` / `#0284C7` ishonchlilik va tahlil aksenti)  
**Moslashuvchanlik:** Mobil (360px+), planshet (768px+), desktop (1280px+)  

### 1.1. Platformaning asosiy maqsadlari
1. O'zbekiston aholisining barcha 14 ta ma'muriy hududi bo'yicha sog'lom turmush tarzi indeksini (STTI) anonim va tizimli ravishda o'lchash.
2. Har bir foydalanuvchiga 6 ta asosiy yo'nalish bo'yicha o'z-o'zini baholash natijasini, zaif tomonlarini, shaxsiy tavsiyalarni hamda 7 kunlik va 30 kunlik amaliy rejalarni taqdim etish.
3. Tadqiqotchilar va administratorlar uchun anonimlashtirilgan, SPSS/R/Python tahliliga tayyor ilmiy ma'lumotlar bazasi, hududiy xarita, statistik testlar va davriy hisobotlar tizimini yaratish.

### 1.2. Tibbiy va ilmiy ogohlantirish (majburiy disclaimer)
- **Natija sahifasida:** *«Diqqat! Ushbu test natijasi o'z-o'zini baholash vositasi bo'lib, tibbiy tashxis hisoblanmaydi. Surunkali kasalliklar, jarohatlar yoki sog'lig'ingiz bilan bog'liq shubhalar mavjud bo'lsa, har qanday jismoniy mashq yoki ovqatlanish rejasini boshlashdan oldin shifokor bilan maslahatlashing.»*
- **Metodologik eslatma:** *«So'rovnoma mualliflik metodikasi qoralamasi bo'lib, hozircha rasmiy psixometrik validatsiyadan o'tmagan. Ball chegaralari (80–100 / 50–79 / 0–49) va yosh normalari pilot tadqiqot hamda sohaga oid mutaxassislar tomonidan tasdiqlanishi lozim.»*

---

## 2. Foydalanuvchi rollari va kirish huquqlari

| Rol | Kirish huquqlari | Cheklovlar |
|---|---|---|
| **Mehmon (Anonim tashrif buyuruvchi)** | Bosh sahifa, sog'lom turmush tarzi haqida foydali ma'lumotlar, maxfiylik siyosati, rozilik sahifasi, anonim testni boshlash | Boshqa foydalanuvchilar ma'lumotlari, umumiy statistika va admin panelga kirish taqiqlangan |
| **Respondent (Ro'yxatdan o'tgan yoki anonim sessiya egasi)** | Shaxsiy kabinet: faqat o'z javoblari, o'z STTI natijasi, grafiklar, tavsiyalar, 7/30 kunlik rejalar va vazifalarni belgilash | Boshqa respondentlarning ma'lumotlari, hududiy xarita va agregat statistikani ko'ra olmaydi (DB darajasida RLS bilan cheklangan) |
| **Administrator / Tadqiqotchi** | Himoyalangan alohida admin panel (server tomonida tasdiqlangan rol + MFA qo'llab-quvvatlovi): umumiy statistika, 14 hudud tahlili va xarita, ilmiy modul, metodika versiyalarini boshqarish, avtomatik hisobotlar, anonim eksportlar, audit jurnali | Har bir metodika o'zgarishi yangi versiya yaratadi va `admin_audit_log` da qayd etiladi; shaxsni bevosita aniqlovchi PII ma'lumotlari tizimda saqlanmaydi |

---

## 3. Maxfiylik, anonimlik va voyaga yetmaganlar roziligi

1. **PII yig'ilmaydi:** Foydalanuvchidan ism, familiya, otasining ismi, telefon raqami, uy manzili yoki pasport/JSHSHIR ma'lumotlari **so'ralmaydi va saqlanmaydi**.
2. **Anonim identifikator:** Har bir respondentga tizim tomonidan avtomatik anonim kod (`anonymous_code`, format: `STT-YYYY-XXXXXX`) beriladi.
3. **Demografik maydonlar (testdan oldin):**
   - `age` — Yosh (butun son, `15` dan `100` gacha; 15 yoshdan kichiklar uchun ogohlantirish)
   - `age_group` — Avtomatik hisoblanuvchi yosh guruhi (6 ta):
     - `1` = `15-18` (15–18 yosh)
     - `2` = `19-25` (19–25 yosh)
     - `3` = `26-35` (26–35 yosh)
     - `4` = `36-45` (36–45 yosh)
     - `5` = `46-60` (46–60 yosh)
     - `6` = `60+` (60 yosh va undan katta)
   - `sex` — Jins (SPSS kodlari):
     - `1` = `male` («Erkak»)
     - `2` = `female` («Ayol»)
     - `9` = `prefer_not_to_say` («Aytishni xohlamayman»)
   - `region_code` — Hudud (O'zbekistonning 14 ta ma'muriy birligi, SPSS kodlari `1..14`):
     1. `QR` (`1`) — Qoraqalpog'iston Respublikasi
     2. `AN` (`2`) — Andijon viloyati
     3. `BU` (`3`) — Buxoro viloyati
     4. `FA` (`4`) — Farg'ona viloyati
     5. `JI` (`5`) — Jizzax viloyati
     6. `XO` (`6`) — Xorazm viloyati
     7. `NA` (`7`) — Namangan viloyati
     8. `NV` (`8`) — Navoiy viloyati
     9. `QA` (`9`) — Qashqadaryo viloyati
     10. `SA` (`10`) — Samarqand viloyati
     11. `SI` (`11`) — Sirdaryo viloyati
     12. `SU` (`12`) — Surxondaryo viloyati
     13. `TO` (`13`) — Toshkent viloyati
     14. `TS` (`14`) — Toshkent shahri
   - `district` — Tuman / shahar nomi (ixtiyoriy matn maydoni)
   - `research_consent` — Ma'lumotlarni anonim holda ilmiy-statistik qayta ishlashga rozilik (majburiy tasdiq, vaqt tamg'asi `consent_given_at` va rozilik matni versiyasi saqlanadi).
4. **Voyaga yetmaganlar (18 yoshdan kichiklar — `age < 18`):**
   - Admin sozlamasi (`minor_consent_required`, sukut bo'yicha `true`) yoqilgan bo'lsa, 18 yoshdan kichik respondent uchun qo'shimcha **«Ota-ona yoki qonuniy vakil roziligi»** bosqichi ko'rsatiladi.
   - Ushbu bosqichda ota-ona/qonuniy vakil ishtiroki, rozilik tasdig'i (`guardian_consent_given = true`), vakil maqomi (`ota`, `ona`, `qonuniy_vakil`) va vaqt tamg'asi (`guardian_consent_at`) qayd etiladi (vakilning ham ismi/telefoni olinmaydi — anonimlik saqlanadi).
   - Admin panelda ushbu mexanizmni yoqish/o'chirish va huquqiy rozilik matnini tahrirlash imkoniyati mavjud (barcha o'zgarishlar audit jurnaliga yoziladi).

---

## 4. Baholash tuzilmasi: 6 ta yo'nalish va 20 ta savol (Jami 100 ball)

| № | Yo'nalish kodi (`domain`) | Yo'nalish nomi (O'zbekcha) | Savollar | Savol soni | Maksimal ball |
|---|---|---|---|---:|---:|
| 1 | `physical_activity` | Jismoniy faollik | Q1–Q5 | 5 | 25 |
| 2 | `nutrition` | Ovqatlanish madaniyati | Q6–Q9 | 4 | 20 |
| 3 | `sleep` | Uyqu sifati va rejimi | Q10–Q12 | 3 | 15 |
| 4 | `harmful_habits` | Zararli odatlar | Q13–Q15 | 3 | 15 |
| 5 | `mental_wellbeing` | Ruhiy holat va kun tartibi | Q16–Q18 | 3 | 15 |
| 6 | `motivation` | Sog'lom turmush tarziga motivatsiya | Q19–Q20 | 2 | 10 |
| **Jami** | | | **Q1–Q20** | **20** | **100** |

### 4.1. Umumiy qoidalar
- Har bir savolning maksimal balli `5`, boshlang'ich vazni `weight = 1.0`.
- Har bir savolda 5 ta baholanadigan variant (ballari: `5`, `4`, `3`, `2`, `0` — Q10 da yosh guruhiga bog'liq jadval asosida `0..5`) va qo'shimcha **«Javob berishni xohlamayman»** varianti (`is_prefer_not_to_answer = true`, `score = NULL`, SPSS missing code = `99`) mavjud.
- Respondent istalgan ruxsat etilgan (`allow_skip = true`) savolni o'tkazib yuborishi mumkin (`score = NULL`, SPSS missing code = `98`).
- Sezgir savollar (`is_sensitive = true`): Q13, Q14, Q15, Q16, Q17.

---

## 5. Savollar, javob variantlari, ballar va metodologik izohlar (v1.0)

### 1-yo'nalish: Jismoniy faollik (`physical_activity`, max 25 ball)

#### Q1 (`q01_weekly_exercise`)
- **Savol:** Haftada necha kun kamida 30 daqiqa davomida o'rtacha yoki yuqori jismoniy mashqlar (yugurish, tez yurish, sport, badantarbiya) bilan shug'ullanasiz?
- **Metodologik izoh:** JSST (WHO) haftasiga kamida 150 daqiqa o'rtacha jismoniy faollikni tavsiya etadi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Har kuni yoki haftada 5–7 kun
  2. `code=4`, `score=4`: Haftada 3–4 kun
  3. `code=3`, `score=3`: Haftada 2 kun
  4. `code=2`, `score=2`: Haftada 1 kun
  5. `code=0`, `score=0`: Umuman shug'ullanmayman
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

#### Q2 (`q02_daily_walking`)
- **Savol:** Odatdagi bir kunda piyoda qancha vaqt yurasiz?
- **Metodologik izoh:** Kundalik bazaviy aerob faollik va yurak-qon tomir tizimi yuklamasini baholaydi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: 60 daqiqa va undan ko'p
  2. `code=4`, `score=4`: 40–59 daqiqa
  3. `code=3`, `score=3`: 20–39 daqiqa
  4. `code=2`, `score=2`: 10–19 daqiqa
  5. `code=0`, `score=0`: 10 daqiqadan kam
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

#### Q3 (`q03_sedentary_time`)
- **Savol:** Kuniga o'rtacha necha soat o'tirgan holatda (ish, o'qish, kompyuter, televizor, transport) o'tkazasiz?
- **Metodologik izoh:** Gipodinamiya xavfini (uzoq vaqt harakatsiz o'tirish) teskari shkala bo'yicha o'lchaydi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: 4 soatdan kam
  2. `code=4`, `score=4`: 4–6 soat
  3. `code=3`, `score=3`: 6–8 soat
  4. `code=2`, `score=2`: 8–10 soat
  5. `code=0`, `score=0`: 10 soatdan ko'p
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

#### Q4 (`q04_strength_flexibility`)
- **Savol:** Mushaklarni mustahkamlovchi (turnik, otjimaniya, trenajyor) yoki cho'zilish (stretching, ertalabki gimnastika) mashqlarini qanchalik tez-tez bajarasiz?
- **Metodologik izoh:** Tayanch-harakat tizimi va mushak massasini saqlash bo'yicha haftalik chastotani baholaydi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Haftada 3 marta va undan ko'p
  2. `code=4`, `score=4`: Haftada 2 marta
  3. `code=3`, `score=3`: Haftada 1 marta
  4. `code=2`, `score=2`: Oyiga bir necha marta
  5. `code=0`, `score=0`: Hech qachon bajarmayman
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

#### Q5 (`q05_sport_participation`)
- **Savol:** Biror sport turi, to'garak, fitnes zali yoki muntazam ochiq havodagi sport mashg'ulotlarida qatnashasizmi?
- **Metodologik izoh:** Hududiy sport infratuzilmasidan foydalanish va tizimli sport bilan shug'ullanish darajasini aks ettiradi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Ha, muntazam (haftasiga 3+ marta)
  2. `code=4`, `score=4`: Ha, haftada 1–2 marta
  3. `code=3`, `score=3`: Vaqti-vaqti bilan (mavsumiy yoki oyiga 1–3 marta)
  4. `code=2`, `score=2`: Hozircha yo'q, lekin yaqin oyda boshlashni rejalashtirganman
  5. `code=0`, `score=0`: Yo'q, umuman qatnashmayman
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

---

### 2-yo'nalish: Ovqatlanish madaniyati (`nutrition`, max 20 ball)

#### Q6 (`q06_meal_regularity`)
- **Savol:** Kundalik ovqatlanish tartibingiz (nonushta, tushlik, kechki ovqatni o'z vaqtida iste'mol qilish) qanchalik muntazam?
- **Metodologik izoh:** Metabolik marom va oshqozon-ichak tizimi salomatligi uchun ovqatlanish muntazamligini baholaydi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Har kuni muntazam (nonushta va asosiy ovqatlar o'z vaqtida)
  2. `code=4`, `score=4`: Ko'pincha muntazam (haftasiga 5–6 kun)
  3. `code=3`, `score=3`: O'rtacha (ba'zan nonushta yoki tushlik o'tkazib yuboriladi)
  4. `code=2`, `score=2`: Tartibsiz (ko'pincha kuniga 1–2 marta yoki kechqurun ko'p ovqatlanaman)
  5. `code=0`, `score=0`: Umuman tartib yo'q
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

#### Q7 (`q07_fruits_vegetables`)
- **Savol:** Kunlik taomnomangizda yangi meva, sabzavot va ko'katlar qancha miqdorda bo'ladi?
- **Metodologik izoh:** JSST kuniga kamida 400 g (taxminan 4–5 porsiya) meva-sabzavot iste'molini tavsiya qiladi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Har kuni 4–5 porsiya va undan ko'p
  2. `code=4`, `score=4`: Har kuni 2–3 porsiya
  3. `code=3`, `score=3`: Kuniga 1 porsiya yoki haftada 4–5 kun
  4. `code=2`, `score=2`: Haftada 1–3 kun
  5. `code=0`, `score=0`: Deyarli iste'mol qilmayman
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

#### Q8 (`q08_water_intake`)
- **Savol:** Kuniga o'rtacha qancha toza ichimlik suvi ichasiz (choy, qahva va gazli ichimliklardan tashqari)?
- **Metodologik izoh:** Gidratatsiya darajasi va suv ichish odatini baholaydi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: 2 litr va undan ko'p (8+ stakan)
  2. `code=4`, `score=4`: 1,5 – 2 litr (6–7 stakan)
  3. `code=3`, `score=3`: 1 – 1,5 litr (4–5 stakan)
  4. `code=2`, `score=2`: 0,5 – 1 litr (2–3 stakan)
  5. `code=0`, `score=0`: 0,5 litrdan kam
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

#### Q9 (`q09_fastfood_sugar`)
- **Savol:** Fastfud, qovurilgan yog'li taomlar, shirin gazli ichimliklar va ortiqcha shakarli mahsulotlarni qanchalik tez-tez iste'mol qilasiz?
- **Metodologik izoh:** Trans-yog'lar, oddiy shakar va tuz yuklamasini teskari shkala bo'yicha o'lchaydi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Deyarli hech qachon (oyiga 1–2 martadan kam)
  2. `code=4`, `score=4`: Kamdan-kam (haftada 1 martadan kam)
  3. `code=3`, `score=3`: Haftada 1–2 marta
  4. `code=2`, `score=2`: Haftada 3–5 marta
  5. `code=0`, `score=0`: Har kuni yoki kuniga bir necha marta
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

---

### 3-yo'nalish: Uyqu sifati va rejimi (`sleep`, max 15 ball)

#### Q10 (`q10_sleep_duration`) — Yoshga moslashtirilgan baholash!
- **Savol:** Bir kecha-kunduzda o'rtacha necha soat uxlaysiz?
- **Metodologik izoh:** Uyqu davomiyligi yoshga bog'liq fiziologik normaga (NSF/JSST tavsiyalari asosida) muvofiq yosh guruhlari jadvali orqali baholanadi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`, `age_adjusted = true`
- **Variantlar va yosh guruhlari bo'yicha ball jadvali (`age_scoring_matrix`, v1.0, admin tahrirlashi mumkin):**

| Variant kodi | Javob matni | `15-18` (O'smirlar) | `19-25` | `26-35` | `36-45` | `46-60` | `60+` |
|---|---|---:|---:|---:|---:|---:|---:|
| `1` | 5 soatdan kam | 0 | 0 | 0 | 0 | 0 | 0 |
| `2` | 5–6 soat | 1 | 2 | 2 | 2 | 2 | 2 |
| `3` | 6–7 soat | 3 | 4 | 4 | 4 | 4 | 4 |
| `4` | 7–8 soat | 4 | 5 | 5 | 5 | 5 | 5 |
| `5` | 8–9 soat | 5 | 5 | 5 | 5 | 4 | 4 |
| `6` | 9–10 soat | 5 | 3 | 3 | 3 | 2 | 2 |
| `7` | 10 soatdan ko'p | 2 | 1 | 1 | 1 | 1 | 1 |
| `99` | Javob berishni xohlamayman | NULL | NULL | NULL | NULL | NULL | NULL |

#### Q11 (`q11_sleep_quality`)
- **Savol:** Ertalab uyg'onganingizda o'zingizni qanchalik tetik va dam olgan his qilasiz?
- **Metodologik izoh:** Uyquning subyektiv tiklovchi sifatini va uyqu buzilishlari belgilarini baholaydi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Har doim tetik va kuch-quvvatga to'la uyg'onaman
  2. `code=4`, `score=4`: Ko'pincha tetik uyg'onaman
  3. `code=3`, `score=3`: Ba'zan charchoq bilan uyg'onaman
  4. `code=2`, `score=2`: Ko'pincha uyqum to'ymagan va lanj holatda uyg'onaman
  5. `code=0`, `score=0`: Deyarli har kuni kuchli charchoq bilan uyg'onaman
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

#### Q12 (`q12_sleep_schedule`)
- **Savol:** Uyquga yotish va uyg'onish vaqtingiz barqarormi (uxlashdan oldin telefon/ekrandan foydalanishni ham inobatga olgan holda)?
- **Metodologik izoh:** Sirkadian ritm barqarorligi va uyqu gigiyenasini baholaydi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Ha, har kuni deyarli bir vaqtda (soat 23:00 gacha) yotaman va ekransiz uxlayman
  2. `code=4`, `score=4`: Ko'pincha tartibga amal qilaman, dam olish kunlari biroz farq qiladi
  3. `code=3`, `score=3`: O'rtacha, ko'pincha uxlashdan oldin telefon/ekranga qarayman
  4. `code=2`, `score=2`: Ko'pincha yarim tundan keyin va turli vaqtlarda uxlayman
  5. `code=0`, `score=0`: Uyqu tartibim mutlaqo yo'q (doimiy kech uxlash yoki uyqusizlik)
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

---

### 4-yo'nalish: Zararli odatlar (`harmful_habits`, max 15 ball)

#### Q13 (`q13_tobacco_nicotine`)
- **Savol:** Tamaki mahsulotlari (sigaret, elektron sigaret/veyp, nosvoy, chilim) iste'mol qilasizmi?
- **Metodologik izoh:** Nikotin va tamaki mahsulotlaridan foydalanish chastotasini baholaydi (sezgir savol).
- **Bayroqlar:** `is_sensitive = true`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Yo'q, umuman iste'mol qilmayman
  2. `code=4`, `score=4`: Ilgari iste'mol qilganman, lekin hozir butunlay tashlaganman
  3. `code=3`, `score=3`: Juda kamdan-kam (oyiga 1–2 marta)
  4. `code=2`, `score=2`: Haftada bir necha marta
  5. `code=0`, `score=0`: Har kuni iste'mol qilaman
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

#### Q14 (`q14_alcohol_use`)
- **Savol:** Spirtli ichimliklarni qanchalik tez-tez iste'mol qilasiz?
- **Metodologik izoh:** Alkogol iste'moli bilan bog'liq xavf darajasini baholaydi (sezgir savol).
- **Bayroqlar:** `is_sensitive = true`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Umuman iste'mol qilmayman
  2. `code=4`, `score=4`: Yiliga bir necha marta (faqat bayram/marosimlarda, juda kam)
  3. `code=3`, `score=3`: Oyiga 1–2 marta
  4. `code=2`, `score=2`: Haftada 1–2 marta
  5. `code=0`, `score=0`: Haftada 3 marta va undan ko'p
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

#### Q15 (`q15_energy_drinks_stimulants`)
- **Savol:** Energetik ichimliklar, haddan tashqari ko'p kofein (kuniga 4+ finjon) yoki boshqa zararli stimulyatorlardan foydalanasizmi?
- **Metodologik izoh:** Yurak-qon tomir va asab tizimiga ortiqcha yuklama beruvchi stimulyatorlar iste'molini o'lchaydi (sezgir savol).
- **Bayroqlar:** `is_sensitive = true`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Yo'q, umuman foydalanmayman
  2. `code=4`, `score=4`: Juda kamdan-kam (oyiga 1–2 martadan kam)
  3. `code=3`, `score=3`: Haftada 1–2 marta
  4. `code=2`, `score=2`: Haftada 3–5 marta
  5. `code=0`, `score=0`: Har kuni foydalanaman
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

---

### 5-yo'nalish: Ruhiy holat va kun tartibi (`mental_wellbeing`, max 15 ball)

#### Q16 (`q16_stress_level`)
- **Savol:** So'nggi 1 oy davomida kuchli stress, asabiylik yoki ruhiy zo'riqishni qanchalik tez-tez his qildingiz?
- **Metodologik izoh:** Subyektiv stress darajasi va psixoemotsional yuklamani baholaydi (sezgir savol).
- **Bayroqlar:** `is_sensitive = true`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Deyarli hech qachon, o'zimni xotirjam his qilaman
  2. `code=4`, `score=4`: Kamdan-kam, va tezda o'zimni qo'lga olaman
  3. `code=3`, `score=3`: Ba'zan (haftada 1–2 marta)
  4. `code=2`, `score=2`: Ko'pincha (haftada 3–5 marta)
  5. `code=0`, `score=0`: Deyarli har kuni doimiy stress holatidaman
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

#### Q17 (`q17_emotional_recovery`)
- **Savol:** Stress va charchoqni yengish uchun sog'lom usullardan (ochiq havoda sayr, nafas mashqlari, xobbi, yaqinlar bilan muloqot) foydalanasizmi?
- **Metodologik izoh:** Psixologik tiklanish (coping) ko'nikmalari va ijtimoiy qo'llab-quvvatlash darajasini baholaydi (sezgir savol).
- **Bayroqlar:** `is_sensitive = true`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Ha, muntazam foydalanaman va bu menga yaxshi yordam beradi
  2. `code=4`, `score=4`: Ko'pincha foydalanaman
  3. `code=3`, `score=3`: Ba'zan, vaqt topganimda
  4. `code=2`, `score=2`: Kamdan-kam, odatda charchoqni ichimda saqlayman
  5. `code=0`, `score=0`: Yo'q, dam olish va tiklanishga umuman vaqt ajratmayman
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

#### Q18 (`q18_daily_routine_screen`)
- **Savol:** Ish/o'qish va dam olish o'rtasidagi muvozanatni hamda bo'sh vaqtdagi smartfon/ijtimoiy tarmoq vaqtini nazorat qila olasizmi?
- **Metodologik izoh:** Kun tartibi intizomi va raqamli gigiyena muvozanatini o'lchaydi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Ha, kun tartibim aniq va bo'sh vaqtimda ekranga 2 soatdan kam vaqt sarflayman
  2. `code=4`, `score=4`: Ko'pincha muvozanatni saqlayman (bo'sh vaqtda ekran 2–3 soat)
  3. `code=3`, `score=3`: O'rtacha (ba'zan ish/o'qish va ekran vaqti me'yoridan oshib ketadi)
  4. `code=2`, `score=2`: Qiyin, bo'sh vaqtimning katta qismi telefonda o'tadi (4–6 soat)
  5. `code=0`, `score=0`: Kun tartibi yo'q, dam olish va ekran vaqtini umuman nazorat qila olmayman
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

---

### 6-yo'nalish: Sog'lom turmush tarziga motivatsiya (`motivation`, max 10 ball)

#### Q19 (`q19_change_readiness`)
- **Savol:** Sog'lig'ingizni yaxshilash va sog'lom odatlarni (sport, to'g'ri ovqatlanish, uyqu rejimi) hayotingizga tatbiq etishga qanchalik tayyorsiz?
- **Metodologik izoh:** Xulq-atvorni o'zgartirishga ichki tayyorlik (Transtheoretical Model asosida) darajasini baholaydi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Allaqachon amal qilyapman va yanada rivojlantirishga tayyorman
  2. `code=4`, `score=4`: Juda yuqori, bugunoq 7/30 kunlik rejani boshlashga tayyorman
  3. `code=3`, `score=3`: Qiziqishim bor, kichik qadamlardan boshlab ko'rmoqchiman
  4. `code=2`, `score=2`: O'ylab yuribman, lekin hozircha boshlashga qiynalyapman
  5. `code=0`, `score=0`: Hozircha o'zgarish kiritish niyatim yo'q
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

#### Q20 (`q20_preventive_awareness`)
- **Savol:** Profilaktik tibbiy ko'rikdan o'tish va sog'lom turmush tarzi haqida ishonchli ma'lumotlarga amal qilishga munosabatingiz qanday?
- **Metodologik izoh:** Profilaktik tibbiy madaniyat va o'z salomatligiga mas'uliyat darajasini baholaydi.
- **Bayroqlar:** `is_sensitive = false`, `allow_skip = true`, `weight = 1.0`
- **Variantlar:**
  1. `code=5`, `score=5`: Har yili profilaktik ko'rikdan o'taman va ilmiy asoslangan tavsiyalarga amal qilaman
  2. `code=4`, `score=4`: 1–2 yilda bir ko'rikdan o'taman, salomatligimni kuzatib boraman
  3. `code=3`, `score=3`: Faqat biror noqulaylik sezganda murojaat qilaman, lekin foydali ma'lumotlarni o'qiyman
  4. `code=2`, `score=2`: Kamdan-kam e'tibor beraman
  5. `code=0`, `score=0`: Umuman e'tibor bermayman va shifokorga bormayman
  6. `code=99`, `score=NULL`, `is_prefer_not_to_answer=true`: Javob berishni xohlamayman

---

## 6. Hisoblash dvigateli (Scoring Engine — faqat backend)

1. **Qayta normallash (Renormalization):**
   - O'tkazib yuborilgan yoki `is_prefer_not_to_answer = true` (`score = NULL`) savollar **0 deb hisoblanmaydi**, balki hisoblash maxrajidan chiqariladi.
   - Har bir domen \(d\) uchun javob berilgan savollar to'plami \(A_d\):
     - Agar \(|A_d| > 0\):
       $$\text{domain\_pct}_d = \frac{\sum_{i \in A_d} \text{score}_i \cdot w_i}{\sum_{i \in A_d} \text{max\_score}_i \cdot w_i} \times 100$$
       $$\text{domain\_score}_d = \frac{\text{domain\_pct}_d}{100} \times \text{domain\_max}_d$$
     - Agar \(|A_d| = 0\): `domain_pct = NULL`, `domain_score = NULL`.
2. **Umumiy STTI indeksi (0–100):**
   - Barcha javob berilgan savollar bo'yicha vaznlangan normallangan qiymat:
     $$\text{STTI} = \frac{\sum_{d \in D_{\text{valid}}} \text{domain\_score}_d}{\sum_{d \in D_{\text{valid}}} \text{domain\_max}_d} \times 100$$
   - 2 xonagacha yaxlitlanadi (`0.00–100.00`).
3. **To'liqlik statusi (`completeness_status`):**
   - `complete`: barcha 20 ta savolga baholanadigan javob berilgan.
   - `renormalized`: kamida 14 ta savolga (`>= 70%`) VA har bir domenda kamida 50% savolga javob berilgan (ba'zi savollar o'tkazib yuborilgan/rad etilgan).
   - `incomplete`: 14 tadan kam savolga (`< 70%`) YOKI kamida 1 ta domenda 50% dan kam savolga javob berilgan. Bu holatda natija sahifasida «Natija to'liq emas» ogohlantirishi ko'rsatiladi va STTI taxminiy/to'liq emas maqomda qayd etiladi (`level = 'incomplete'`).
4. **STTI darajalari (metodika versiyasida saqlanadi, admin tahrirlaydi):**
   - `80–100` → **`high`** («Yuqori daraja — Sog'lom turmush tarzi yaxshi shakllangan»)
   - `50–79` → **`medium`** («O'rta daraja — Yaxshilash uchun imkoniyatlar bor»)
   - `0–49` → **`needs_attention`** («E'tibor talab daraja — Tizimli o'zgarishlar tavsiya etiladi»)
   - To'liq bo'lmagan sessiya → **`incomplete`** («Natija to'liq emas — Aniq baholash uchun ko'proq savollarga javob bering»)
5. **Eng past 3 ta yo'nalish (`lowest_domains`):**
   - Javob berilgan domenlar `domain_pct` bo'yicha o'sish tartibida saralanadi (teng bo'lsa, `domain_max` kattasi oldin, so'ngra domen tartib raqami bo'yicha) va birinchi 3 tasi tanlanadi.

---

## 7. Shaxsiylashtirilgan tavsiyalar va 7/30 kunlik rejalar

1. **Shablonlar bazada saqlanadi:** Barcha umumiy tavsiyalar (6 ta yo'nalish), darajaga bog'liq domen tavsiyalari (`high`, `medium`, `needs_attention`), 7 kunlik va 30 kunlik reja shablonlari `recommendations` / `plan_templates` jadvallarida saqlanadi va admin tomonidan tahrirlanadi.
2. **7 kunlik amaliy reja (`weekly_plans`):**
   - 7 kunning har biri uchun: **kun maqsadi**, **jismoniy mashqlar**, **ovqatlanish tavsiyasi**, **dam olish/uyqu rejasi**, **amaliy vazifalar (checkbox)**, **kutilayotgan natija**.
   - Eng past 3 ta yo'nalishga alohida urg'u beriladi; yosh guruhi (`15-18`, `19-25`, ..., `60+`) va `physical_activity` foiziga qarab yuklama xavfsiz darajada moslashtiriladi (masalan, `60+` yoki past faollikda yumshoq sayr va bo'g'im mashqlari).
3. **30 kunlik tizimli reja (`monthly_plans`):**
   - 1-hafta: Bazaviy sog'lom odatlarni shakllantirish
   - 2-hafta: Jismoniy faollikni bosqichma-bosqich oshirish
   - 3-hafta: Ovqatlanish madaniyati va kun tartibini barqarorlashtirish
   - 4-hafta: Natijalarni mustahkamlash va qayta baholashga tayyorgarlik
4. **Interaktiv kuzatuv:** Foydalanuvchi bajarilgan vazifalarni belgilaydi (`is_completed`), foiz progressi real vaqtda saqlanadi.

---

## 8. Bosh sahifa va ommaviy sahifalar

- **Bosh sahifa (`/`):**
  - Hero blok: shior **«Sog'lom turmush tarzi — sog'lom kelajak sari qadam!»**, qisqa tavsif, yorqin **«Testni boshlash»** tugmasi.
  - Loyiha haqida: maqsad, 6 ta baholash yo'nalishi, to'liq anonimlik kafolati, 3–5 daqiqa davomiylik.
  - Foydali sog'lomlik ma'lumotlari bo'limi (6 ta yo'nalish bo'yicha ishonchli qisqa ma'rifiy kartochkalar).
  - Qanday ishlaydi (4 qadam: Demografiya → 20 savol → STTI tahlil → 7/30 kunlik shaxsiy reja).
- **Maxfiylik siyosati (`/privacy`)** va **Tadqiqot roziligi (`/consent`)** sahifalari.

---

## 9. Respondent oqimi va Test UI (`/test`)

1. Demografik forma (yosh, jins, 14 hududdan biri, tuman — ixtiyoriy) + rozilik checkbox.
2. Agar `age < 18` va admin sozlamasi yoqilgan bo'lsa — Ota-ona / qonuniy vakil roziligi bosqichi.
3. Test interfeysi:
   - Bir vaqtning o'zida bitta savol (1/20 .. 20/20).
   - Progress bar va foiz ko'rsatkichi.
   - Orqaga qaytish, javobni o'zgartirish, «O'tkazib yuborish» / «Javob berishni xohlamayman» imkoniyati.
   - Har bir javobdan keyin avtomatik saqlash (`autosave` — DB + mahalliy tiklash).
   - Oxirida yakuniy ko'rib chiqish va tasdiqlash ekrani (nechta savolga javob berilgani, o'tkazib yuborilganlar ro'yxati, «Natijani hisoblash» tugmasi).

---

## 10. Foydalanuvchi shaxsiy kabineti (`/cabinet`)

- Faqat o'zining anonim identifikatori, oldingi test sessiyalari ro'yxati va tanlangan sessiya tahlili.
- Umumiy STTI ko'rsatkichi, daraja nishoni, to'liqlik holati, tibbiy ogohlantirish.
- Grafiklar (Recharts): 6 ta yo'nalish bo'yicha **Radar diagramma** va **Ustunli diagramma (BarChart)**.
- Har bir yo'nalish bo'yicha batafsil tahlil va foydalanuvchining o'z javoblari.
- Shaxsiylashtirilgan tavsiyalar, 7 kunlik va 30 kunlik reja, vazifalarni belgilash va bajarilish foizi.
- Qat'iy izolyatsiya: boshqa foydalanuvchilar va umumiy statistika umuman ko'rinmaydi.

---

## 11. Admin panel (`/admin`)

Alohida autentifikatsiya (email/parol + MFA TOTP qo'llab-quvvatlovi + server tomonida `admin_users` jadvali bo'yicha rol tekshiruvi):
1. **Umumiy ko'rinish (Overview):** jami respondentlar, yakunlangan testlar, o'rtacha STTI, faollik darajasi, yosh/jins taqsimoti, darajalar ulushi.
2. **Hududiy tahlil (14 ta hudud) va O'zbekiston interaktiv xaritasi:**
   - GeoJSON asosidagi 14 hududli xarita (rang kodi: STTI yoki jismoniy faollik bo'yicha).
   - Hudud bosilganda: respondentlar soni, yosh taqsimoti, jins nisbati, jismoniy faollik, ovqatlanish madaniyati, sport bilan shug'ullanish, o'rtacha STTI, boshqa hududlar bilan taqqoslash va targ'ibot zarur bo'lgan yo'nalishlar.
3. **Yosh va jins taqqoslash:** 6 ta yosh guruhi (`15–18`, `19–25`, `26–35`, `36–45`, `46–60`, `60+`) va jinslar kesimida interaktiv grafiklar (Pie, Bar, Line, hududiy taqqoslash, STTI taqsimoti).
4. **Ko'p mezonli filtrlar:** yosh/yosh guruhi, jins, hudud, tuman, sana oralig'i, natija darajasi, muayyan savol javobi bo'yicha.
5. **Metodika va kontent boshqaruvi:** savollarni tahrirlash/qo'shish, variantlar/ballar/vaznlar/Q10 yosh jadvali/daraja chegaralari/tavsiya matnlari/voyaga yetmaganlar roziligi sozlamasini o'zgartirish. Har bir o'zgarish yangi `methodology_versions` yozuvini yaratadi va `admin_audit_log` da qayd etiladi.

---

## 12. Ilmiy tahlil moduli (`/admin/science` — faqat admin)

1. **Tavsifiy statistika:** har bir savol va domen bo'yicha chastotalar, foizlar, o'rtacha (Mean), mediana (Median), standart og'ish (SD), IQR, missing soni.
2. **Guruhlarni taqqoslash:**
   - 2 guruh: normallik/namuna hajmiga qarab Welch t-testi yoki Mann–Whitney U testi + effekt o'lchami (Cohen's d / rank-biserial r) va p-qiymat.
   - 3+ guruh: bir omilli ANOVA yoki Kruskal–Wallis H testi + effekt o'lchami (η² / ε²) va p-qiymat.
   - Avtomatik tanlash qoidasi (Shapiro–Wilk / skewness-kurtosis + n < 30 tekshiruvi) va aniq statistik ogohlantirishlar.
3. **Korrelyatsiya va ishonchlilik:**
   - Domenlararo Pearson \(r\) va Spearman \(\rho\) korrelyatsiya matritsasi (p-qiymatlar bilan).
   - Ichki izchillik: Cronbach's \(\alpha\) (umumiy va domenlar bo'yicha) hamda McDonald's \(\omega\) (bitta omilli yuklamalar asosida).
4. **Vaqt bo'yicha dinamika:** kunlik/haftalik/oylik STTI va domen o'rtachalari trendi.
5. **6 ta oldindan belgilangan tadqiqot gipotezasi (Preset Hypotheses):**
   - **H1:** Yosh guruhlari va jismoniy faollik darajasi o'rtasidagi bog'liqlik.
   - **H2:** Jinslar kesimida STTI va domen ko'rsatkichlaridagi farqlar.
   - **H3:** O'zbekistonning 14 ta hududi o'rtasida sog'lom turmush tarzi indeksidagi farqlar.
   - **H4:** Uyqu sifati/davomiyligi va jismoniy faollik o'rtasidagi korrelyatsiya.
   - **H5:** Ovqatlanish madaniyati va umumiy STTI indeksi o'rtasidagi bog'liqlik.
   - **H6:** Motivatsiya darajasi va jismoniy faollik o'rtasidagi bog'liqlik.
   - *Majburiy ilmiy izoh:* **«Ushbu tahlil kuzatuv (observational/cross-sectional) ma'lumotlariga asoslangan bo'lib, sabab-oqibat (causal) xulosasini bermaydi.»**
6. **Ilmiy eksportlar (server tomonida, to'liq anonim):**
   - XLSX (bir nechta varaq: data, summary, codebook), CSV, PDF (tahlil hisoboti).
   - **SPSS-mos CSV + alohida Codebook (JSON/CSV/TXT):** barqaror o'zgaruvchi nomlari (`q01_weekly_exercise`..`q20_preventive_awareness`), o'zgaruvchi yorliqlari, raqamli qiymat yorliqlari, missing-value kodlari (`98` = o'tkazib yuborilgan, `99` = javob berishni xohlamayman). R (`readr`/`haven`) va Python (`pandas`) da bevosita o'qiladi.

---

## 13. Avtomatik davriy hisobotlar (`/admin/reports`)

- **Davriylik:** kunlik (`daily`), haftalik (`weekly`), oylik (`monthly`), choraklik (`quarterly`), yillik (`annual`).
- **Tarkibi:** davr oralig'i, respondentlar soni, demografik kesim, 14 hudud taqsimoti, STTI va 6 domen natijalari, asosiy statistik ko'rsatkichlar, grafik ma'lumotlari, oldingi davr bilan taqqoslash (`delta`), faqat tavsifiy-statistik (sabab-oqibat da'vosisiz) avtomatik xulosa matni.
- **Formatlar:** server tomonida yaratiladigan PDF va Excel (XLSX) yuklab olish.
- **Rejalashtirilgan yaratish:** Supabase `pg_cron` + Edge Function orqali avtomatik jadval asosida hamda admin tomonidan qo'lda yaratish.

---

## 14. Xavfsizlik va maxfiylik talablari

1. Barcha jadvallarda Row Level Security (RLS) yoqilgan va avtomatlashtirilgan testlar bilan isbotlangan (User A hech qachon User B satrlarini o'qiy/o'zgartira olmaydi).
2. Har bir admin API/Edge Function so'rovida JWT tekshiruvi + server tomonida `admin_users` jadvalidan rol tasdiqlanadi (hech qachon `user_metadata` yoki klient bayrog'iga ishonilmaydi).
3. `SUPABASE_SERVICE_ROLE_KEY` va boshqa maxfiy kalitlar hech qachon Vite frontend bundle (`VITE_*`) tarkibiga kirmaydi — build inspeksiyasi bilan tekshiriladi.
4. Kirish ma'lumotlarini qat'iy validatsiya qilish (Zod), rate limiting (Edge Functions / DB), barcha admin amallarini audit jurnaliga yozish, zaxira nusxa (backup) tartibini hujjatlashtirish.

---

## 15. Yakuniy qabul mezonlari (15 ta End-to-End talab — Definition of Done)

Platforma quyidagi 15 ta talabning **barchasi** real PostgreSQL/Supabase ma'lumotlar bazasi bilan to'liq ishlaganda yakunlangan hisoblanadi:

1. **Bosh sahifa va huquqiy sahifalar:** Shior, loyiha haqida, 6 yo'nalish foydali ma'lumotlari, «Testni boshlash», Maxfiylik siyosati va Rozilik sahifalari o'zbek (lotin) tilida, yashil-oq-ko'k dizaynda, mobil/planshet/desktop moslashuvchan holda ishlaydi.
2. **Anonim demografiya va voyaga yetmaganlar roziligi:** Ism/telefon so'ramasdan yosh, jins, 14 hudud, tuman (ixtiyoriy) va rozilik yig'iladi, anonim kod beriladi; 18 yoshdan kichiklar uchun admin sozlay oladigan ota-ona/vasiy roziligi bosqichi ishlaydi.
3. **20 savolli interaktiv test oqimi:** Bitta savoldan ko'rsatish, progress foizi, orqaga qaytish, javobni o'zgartirish, autosave, «Javob berishni xohlamayman» (`NULL`) / o'tkazib yuborish va yakuniy tasdiqlash ishlaydi.
4. **Versiyalangan metodika bazasi:** Barcha savollar, variantlar, ballar, Q10 yosh jadvali, chegaralar va tavsiyalar `methodology_versions` orqali saqlanadi va har bir `test_session` o'z metodika versiyasiga bog'lanadi.
5. **Backend scoring engine va unit testlar:** 6 domen (25/20/15/15/15/10 = 100), Q10 yoshga mos baholash, `NULL` savollarni 0 qilmasdan qayta normallash, to'liq emas holatini aniqlash, eng past 3 domen va tibbiy ogohlantirish ishlaydi hamda unit testlardan o'tadi.
6. **Shaxsiylashtirilgan tavsiyalar va 7/30 kunlik rejalar:** DB shablonlari asosida eng past 3 domenga ustuvor, yosh va faollikka mos xavfsiz 7 kunlik va 30 kunlik rejalar yaratiladi hamda foydalanuvchi bajargan vazifalari bazada saqlanadi.
7. **Izolyatsiya qilingan foydalanuvchi kabineti:** Foydalanuvchi faqat o'z javoblari, STTI natijasi, Radar/Bar grafiklari, tavsiyalari va rejalarini ko'radi; boshqa foydalanuvchilar va agregat statistikaga kira olmaydi.
8. **Himoyalangan admin autentifikatsiyasi:** Alohida admin kirish oqimi, server tomonida rol tekshiruvi va MFA qo'llab-quvvatlovi ishlaydi.
9. **Admin umumiy paneli va ko'p mezonli filtrlar:** Jami ko'rsatkichlar, 6 yosh guruhi, jins taqqoslash, interaktiv grafiklar hamda yosh/jins/hudud/tuman/sana/daraja/javob filtrlari real ma'lumotlarda ishlaydi.
10. **O'zbekiston 14 hududli interaktiv xaritasi (faqat admin):** GeoJSON xarita ranglanadi, hudud bosilganda respondent soni, yosh/jins tarkibi, faollik, ovqatlanish, sport, STTI va hududlararo taqqoslash ko'rsatiladi.
11. **Metodika va kontentni boshqarish + audit:** Savol/variant/ball/vazn/chegara/tavsiya/rozilik o'zgarishlari yangi metodika versiyasini yaratadi va `admin_audit_log` da saqlanadi; eski sessiyalar o'z versiyasida qayta hisoblanadi.
12. **Ilmiy statistik tahlil moduli (faqat admin):** Tavsifiy statistika, t-test/Mann–Whitney, ANOVA/Kruskal–Wallis, Pearson/Spearman, Cronbach's alpha / McDonald's omega, trendlar va 6 ta preset gipoteza (etalo/referens ma'lumotlarda tekshirilgan) ishlaydi.
13. **Server tomonidagi ilmiy eksportlar:** Anonim XLSX, CSV, PDF hamda SPSS-mos CSV + Codebook (R/Python tayyor) eksportlari ishlaydi.
14. **Avtomatik davriy hisobotlar:** Kunlik, haftalik, oylik, choraklik, yillik hisobotlarni jadval bo'yicha va qo'lda yaratish, oldingi davr bilan taqqoslash hamda PDF/XLSX yuklab olish ishlaydi.
15. **Xavfsizlik, RLS testlari va hujjatlar:** Barcha jadvallarda RLS siyosatlari testlar bilan tasdiqlangan, client bundle da maxfiy kalitlar yo'q, ilova xatosiz build bo'ladi, README va yakuniy hisobot (cheklovlar va ekspert validatsiyasi eslatmasi bilan) tayyor.
