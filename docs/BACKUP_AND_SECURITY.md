# Xavfsizlik, Maxfiylik va Zaxira Nusxa (Backup) Tartibi

## 1. Zaxira nusxa olish (Backup) va tiklash tartibi

### 1.1. Avtomatik bulut zaxiralari (Supabase)
- **Pro / Team tarifida:** Supabase avtomatik kunlik zaxira nusxalarini (Daily Backups) va Point-in-Time Recovery (PITR) ni ta'minlaydi.
- **Free tarifida (majburiy tashqi zaxira):** Haftasiga kamida 1 marta (yoki kunlik CI/cron orqali) shifrlangan `pg_dump` zaxirasi olinadi:

```bash
# 1. Faqat ma'lumotlar va sxemani zaxiralash (SUPABASE_DB_URL faqat xavfsiz CI/server muhitida!)
pg_dump "$SUPABASE_DB_URL" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --schema=public \
  --schema=private \
  --file="stti_backup_$(date +%Y%m%d_%H%M%S).dump"

# 2. Zaxira faylini saqlashdan oldin shifrlash (GPG / age)
gpg --symmetric --cipher-algo AES256 stti_backup_YYYYMMDD_HHMMSS.dump
```

### 1.2. Tiklash (Restore) mashqi (chorakda kamida 1 marta)
```bash
# Shifrdan ochish va alohida test/staging bazasiga tiklash
gpg --decrypt stti_backup_YYYYMMDD_HHMMSS.dump.gpg > restore.dump
pg_restore --clean --if-exists --no-owner --dbname="$STAGING_DB_URL" restore.dump
```
Tiklangandan so'ng:
1. `methodology_versions`, `questions`, `test_sessions`, `diagnostic_results`, `admin_audit_log` qatorlar sonini solishtiring.
2. `npm run test:rls` orqali RLS izolyatsiyasini qayta tasdiqlang.

---

## 2. Xavfsizlik arxitekturasi va tekshiruv ro'yxati

| № | Xavfsizlik talabi | Amalga oshirish | Holat |
|---|---|---|---|
| 1 | Barcha 16 ta `public` jadvalda RLS yoqilgan | `0002_rls_policies.sql` + `0004_fix_rls_and_backend_rpcs.sql` | Tasdiqlangan |
| 2 | User A hech qachon User B satrlarini o'qiy/o'zgartira olmaydi | Jonli `tests/security/rls.live.test.ts` (User A vs User B barcha 8 shaxsiy jadvalda 0 qator) | Tasdiqlangan |
| 3 | Admin huquqi faqat serverda tekshiriladi (`user_metadata` ishlatilmaydi) | Non-exposed `private.is_active_admin()` (`public.admin_users` + `is_anonymous = false`) | Tasdiqlangan |
| 4 | Frontend bundle (`dist/`) da maxfiy kalitlar yo'q | `vite.config.ts` build guard + `src/lib/env.ts` + `tests/security/bundle-secrets.test.ts` | Tasdiqlangan |
| 5 | Client ballarni soxtalashtira olmaydi | `guard_user_answer_score()` triggeri + `diagnostic_results`/`weekly_plans`/`monthly_plans` faqat `SELECT` | Tasdiqlangan |
| 6 | PII yig'ilmaydi va eksportlarda shaxsni aniqlovchi maydonlar yo'q | Ism/telefon/manzil ustunlari sxemada mavjud emas; faqat `STT-YYYY-XXXXXX` | Tasdiqlangan |
| 7 | Voyaga yetmaganlar (`<18`) uchun rozilik mexanizmi | `methodology_versions.minor_consent_config` + `demographics` CHECK cheklovi | Tasdiqlangan |
| 8 | Kirish ma'lumotlari validatsiyasi | Frontendda Zod + PostgreSQLda `CHECK` constraints | Tasdiqlangan |
| 9 | Rate limiting | `private.rate_limit_events` + `private.check_rate_limit()` (`score_test_session`: 25 so'rov / 10 daq) | Tasdiqlangan |
| 10 | Immutable Audit Log | `admin_audit_log` (append-only; metodika nashri, hisobotlar, qayta hisoblashlar) | Tasdiqlangan |
| 11 | Admin MFA (TOTP) | Supabase Auth TOTP enrollment (`/admin/security`) va `aal2` kirish tekshiruvi (`/admin/login`) | Tasdiqlangan |
| 12 | Kalitlarni aylantirish (Key Rotation) | Publishable va Service Role kalitlari mustaqil aylantiriladi; `.env.local` `.gitignore` da | Hujjatlashtirilgan |
