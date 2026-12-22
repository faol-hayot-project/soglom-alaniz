# «Sog'lom turmush tarzi» (STTI) — O'zbekiston aholisi uchun diagnostika va ilmiy tahlil platformasi

> **Shior:** *«Sog'lom turmush tarzi — sog'lom kelajak sari qadam!»*  
> **Yagona spetsifikatsiya:** [docs/SPEC.md](docs/SPEC.md)  
> **Xavfsizlik va zaxira tartibi:** [docs/BACKUP_AND_SECURITY.md](docs/BACKUP_AND_SECURITY.md)

---

## Texnologik stek
- **Frontend:** React 19, Vite 6, TypeScript, Tailwind CSS v4, React Router v7, Recharts, Leaflet (O'zbekiston 14 ta hududi GeoJSON — geoBoundaries CC BY 4.0), Zod
- **Backend & Baza:** Supabase (PostgreSQL 17, Auth + Anonymous Sign-Ins + TOTP MFA, Row Level Security, server-side PostgreSQL RPCs, Edge Functions, `pg_cron`)
- **Ilmiy statistika & Eksport:** Sof TypeScript statistik dvigatel (R/SciPy etalonlarida tekshirilgan), ko'p varaqli XLSX (`jszip` OOXML), CSV, SPSS raqamli CSV + Codebook + `.sps` sintaksis, PDF (`jspdf` + `jspdf-autotable`)

---

## 1. Mahalliy ishga tushirish

```bash
git clone <YOUR_GITHUB_REPO_URL>
cd soglom-turmush-tarzi
npm install
```

`.env.example` dan nusxa olib `.env.local` yarating va **faqat ochiq** Supabase kalitlarini kiriting:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
```

> **Xavfsizlik qoidasi:** `SUPABASE_SERVICE_ROLE_KEY` hech qachon `VITE_` prefiksi bilan yozilmaydi va frontend bundle tarkibiga kirmaydi (`vite.config.ts` buni avtomatik bloklaydi).

Ishga tushirish va tekshirish buyruqlari:

```bash
npm run dev          # Mahalliy dev server (http://localhost:5173)
npm run typecheck    # TypeScript qat'iy tekshiruvi
npm run build        # Production build
npm run test         # Barcha unit + statistika + eksport + bundle xavfsizlik testlari
npm run test:rls     # Jonli Supabase RLS izolyatsiya testlari (User A vs User B + Admin blok)
```

---

## 2. Supabase migratsiyalarini qo'llash

1. Supabase Dashboard → **Authentication → Sign In / Providers** bo'limida **Allow anonymous sign-ins** ni yoqing.
2. **SQL Editor** da (yoki `supabase db push` orqali) migratsiyalarni ketma-ket ishga tushiring:
   - `supabase/migrations/0001_initial_schema.sql` — 16 ta jadval, versiyalash, SPSS raqamli kodlash, triggerlar
   - `supabase/migrations/0002_rls_policies.sql` — barcha 16 ta jadvalda RLS va `private.is_active_admin()`
   - `supabase/migrations/0003_seed_methodology_v1.sql` — faqat v1.0 metodika seed (20 savol, 122 variant, Q10 yosh jadvali, 24 tavsiya, 17 reja shabloni)
   - `supabase/migrations/0004_fix_rls_and_backend_rpcs.sql` — backend scoring engine, 7/30 kunlik reja generatori, admin metodika nashri, ilmiy dataset, hisobot generatori, rate limiting
   - `supabase/migrations/0005_scheduled_reports_cron.sql` — *(ixtiyoriy)* `pg_cron` kengaytmasini yoqgach kunlik/haftalik/oylik/choraklik/yillik avtomatik hisobot jadvalini yoqadi
   - `supabase/migrations/0006_code_only_admin_auth.sql` — Email Auth o'chiq bo'lganda ham faqat maxfiy kod (parol) bilan server-tomonda bcrypt orqali admin kirishini ta'minlaydi
3. *(Ixtiyoriy — Edge Functions deploy):*
   ```bash
   supabase functions deploy score-session
   supabase functions deploy admin-export
   supabase functions deploy generate-report
   ```

---

## 3. Administrator kirish kodini (parolini) o'rnatish

Administrator huquqlari **hech qachon** frontenddan yoki `user_metadata` dan berilmaydi va Email Auth talab qilmaydi — kod bcrypt shifrlash bilan `private.admin_access_codes` jadvalida saqlanadi va server tomonida (`public.admin_login_with_code`) tekshiriladi:

1. Supabase Dashboard → **SQL Editor** da `0006_code_only_admin_auth.sql` migratsiyasini ishga tushiring.
2. O'zingiz tanlagan kamida 6 belgili maxfiy kodni o'rnating:

```sql
SELECT private.set_admin_access_code('SIZNING_MAXFIY_KODINGIZ');
```

3. Saytdagi **«Admin»** tugmasini (`/admin/login`) bosib, email/login kiritmasdan **faqat o'sha maxfiy kodni** terib kiring (keyinchalik `/admin/security` sahifasidan kodni almashtirishingiz mumkin).

---

## 4. Ilmiy va tibbiy eslatma (Muhim cheklovlar)
- Platforma **o'z-o'zini baholash vositasi** bo'lib, tibbiy tashxis qo'ymaydi.
- 20 savolli v1.0 metodika mualliflik qoralamasi bo'lib, hozircha rasmiy klinik/psixometrik validatsiyadan o'tmagan.
- STTI chegaralari (`80–100 / 50–79 / 0–49`) va Q10 uyqu yosh normalari pilot tadqiqot hamda sohaga oid ekspertlar (shifokor, diyetolog, sport fiziologi, psixolog) tomonidan tasdiqlanishi lozim.
- Barcha ilmiy statistik natijalar kuzatuv (*observational / cross-sectional*) ma'lumotlariga asoslangan bo'lib, sabab-oqibat (*causal*) da'vosini bermaydi.
