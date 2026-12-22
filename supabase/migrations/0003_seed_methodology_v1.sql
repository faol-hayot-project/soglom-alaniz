-- =============================================================================
-- Migration 0003: Seed Methodology v1.0 (ONLY methodology, ZERO fake user data)
-- Single source of truth: docs/SPEC.md
-- =============================================================================

DO $$
DECLARE
  v_id bigint;
  q_id bigint;
BEGIN
  IF EXISTS (SELECT 1 FROM public.methodology_versions WHERE version_number = 1) THEN
    RETURN;
  END IF;

  -- 1. Methodology Version 1.0
  INSERT INTO public.methodology_versions (
    version_number,
    code,
    label_uz,
    status,
    thresholds,
    completeness_rules,
    age_scoring_rules,
    minor_consent_config,
    notes_uz,
    published_at
  ) VALUES (
    1,
    'v1.0',
    'STTI Metodikasi v1.0 (Mualliflik qoralamasi)',
    'active',
    '{"highMin": 80, "mediumMin": 50}'::jsonb,
    '{"minTotalRatio": 0.70, "minDomainRatio": 0.50}'::jsonb,
    '{
      "q10_sleep_duration": {
        "15-18": {"1": 0, "2": 1, "3": 3, "4": 4, "5": 5, "6": 5, "7": 2},
        "19-25": {"1": 0, "2": 2, "3": 4, "4": 5, "5": 5, "6": 3, "7": 1},
        "26-35": {"1": 0, "2": 2, "3": 4, "4": 5, "5": 5, "6": 3, "7": 1},
        "36-45": {"1": 0, "2": 2, "3": 4, "4": 5, "5": 5, "6": 3, "7": 1},
        "46-60": {"1": 0, "2": 2, "3": 4, "4": 5, "5": 4, "6": 2, "7": 1},
        "60+":   {"1": 0, "2": 2, "3": 4, "4": 5, "5": 4, "6": 2, "7": 1}
      }
    }'::jsonb,
    '{
      "required": true,
      "minAge": 15,
      "adultAge": 18,
      "titleUz": "Ota-ona yoki qonuniy vakil roziligi",
      "bodyUz": "18 yoshga to''lmagan ishtirokchi ushbu anonim so''rovnomada qatnashishi uchun ota-ona yoki qonuniy vakil shartlar bilan tanishib, rozilik tasdig''ini belgilashi lozim. Vakilning ismi yoki telefon raqami olinmaydi."
    }'::jsonb,
    'Boshlang''ich v1.0 metodikasi: 6 yo''nalish, 20 ta savol, maksimal 100 ball. Ekspert validatsiyasi va pilot tadqiqot talab qilinadi.',
    now()
  )
  RETURNING id INTO v_id;

  -- ===========================================================================
  -- DOMAIN 1: Jismoniy faollik (physical_activity) — Q1..Q5 (max 25)
  -- ===========================================================================
  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 1, 'q01_weekly_exercise', 'physical_activity', 1,
    'Haftada necha kun kamida 30 daqiqa davomida o''rtacha yoki yuqori jismoniy mashqlar (yugurish, tez yurish, sport, badantarbiya) bilan shug''ullanasiz?',
    'JSST (WHO) haftasiga kamida 150 daqiqa o''rtacha jismoniy faollikni tavsiya etadi.',
    false, true, false, 1.000, 5.00, 1)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Har kuni yoki haftada 5–7 kun', 5, false, 1),
    (v_id, q_id, 4, 'Haftada 3–4 kun', 4, false, 2),
    (v_id, q_id, 3, 'Haftada 2 kun', 3, false, 3),
    (v_id, q_id, 2, 'Haftada 1 kun', 2, false, 4),
    (v_id, q_id, 0, 'Umuman shug''ullanmayman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 2, 'q02_daily_walking', 'physical_activity', 1,
    'Odatdagi bir kunda piyoda qancha vaqt yurasiz?',
    'Kundalik bazaviy aerob faollik va yurak-qon tomir tizimi yuklamasini baholaydi.',
    false, true, false, 1.000, 5.00, 2)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, '60 daqiqa va undan ko''p', 5, false, 1),
    (v_id, q_id, 4, '40–59 daqiqa', 4, false, 2),
    (v_id, q_id, 3, '20–39 daqiqa', 3, false, 3),
    (v_id, q_id, 2, '10–19 daqiqa', 2, false, 4),
    (v_id, q_id, 0, '10 daqiqadan kam', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 3, 'q03_sedentary_time', 'physical_activity', 1,
    'Kuniga o''rtacha necha soat o''tirgan holatda (ish, o''qish, kompyuter, televizor, transport) o''tkazasiz?',
    'Gipodinamiya xavfini (uzoq vaqt harakatsiz o''tirish) teskari shkala bo''yicha o''lchaydi.',
    false, true, false, 1.000, 5.00, 3)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, '4 soatdan kam', 5, false, 1),
    (v_id, q_id, 4, '4–6 soat', 4, false, 2),
    (v_id, q_id, 3, '6–8 soat', 3, false, 3),
    (v_id, q_id, 2, '8–10 soat', 2, false, 4),
    (v_id, q_id, 0, '10 soatdan ko''p', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 4, 'q04_strength_flexibility', 'physical_activity', 1,
    'Mushaklarni mustahkamlovchi (turnik, otjimaniya, trenajyor) yoki cho''zilish (stretching, ertalabki gimnastika) mashqlarini qanchalik tez-tez bajarasiz?',
    'Tayanch-harakat tizimi va mushak massasini saqlash bo''yicha haftalik chastotani baholaydi.',
    false, true, false, 1.000, 5.00, 4)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Haftada 3 marta va undan ko''p', 5, false, 1),
    (v_id, q_id, 4, 'Haftada 2 marta', 4, false, 2),
    (v_id, q_id, 3, 'Haftada 1 marta', 3, false, 3),
    (v_id, q_id, 2, 'Oyiga bir necha marta', 2, false, 4),
    (v_id, q_id, 0, 'Hech qachon bajarmayman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 5, 'q05_sport_participation', 'physical_activity', 1,
    'Biror sport turi, to''garak, fitnes zali yoki muntazam ochiq havodagi sport mashg''ulotlarida qatnashasizmi?',
    'Hududiy sport infratuzilmasidan foydalanish va tizimli sport bilan shug''ullanish darajasini aks ettiradi.',
    false, true, false, 1.000, 5.00, 5)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Ha, muntazam (haftasiga 3+ marta)', 5, false, 1),
    (v_id, q_id, 4, 'Ha, haftada 1–2 marta', 4, false, 2),
    (v_id, q_id, 3, 'Vaqti-vaqti bilan (mavsumiy yoki oyiga 1–3 marta)', 3, false, 3),
    (v_id, q_id, 2, 'Hozircha yo''q, lekin yaqin oyda boshlashni rejalashtirganman', 2, false, 4),
    (v_id, q_id, 0, 'Yo''q, umuman qatnashmayman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  -- ===========================================================================
  -- DOMAIN 2: Ovqatlanish madaniyati (nutrition) — Q6..Q9 (max 20)
  -- ===========================================================================
  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 6, 'q06_meal_regularity', 'nutrition', 2,
    'Kundalik ovqatlanish tartibingiz (nonushta, tushlik, kechki ovqatni o''z vaqtida iste''mol qilish) qanchalik muntazam?',
    'Metabolik marom va oshqozon-ichak tizimi salomatligi uchun ovqatlanish muntazamligini baholaydi.',
    false, true, false, 1.000, 5.00, 6)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Har kuni muntazam (nonushta va asosiy ovqatlar o''z vaqtida)', 5, false, 1),
    (v_id, q_id, 4, 'Ko''pincha muntazam (haftasiga 5–6 kun)', 4, false, 2),
    (v_id, q_id, 3, 'O''rtacha (ba''zan nonushta yoki tushlik o''tkazib yuboriladi)', 3, false, 3),
    (v_id, q_id, 2, 'Tartibsiz (ko''pincha kuniga 1–2 marta yoki kechqurun ko''p ovqatlanaman)', 2, false, 4),
    (v_id, q_id, 0, 'Umuman tartib yo''q', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 7, 'q07_fruits_vegetables', 'nutrition', 2,
    'Kunlik taomnomangizda yangi meva, sabzavot va ko''katlar qancha miqdorda bo''ladi?',
    'JSST kuniga kamida 400 g (taxminan 4–5 porsiya) meva-sabzavot iste''molini tavsiya qiladi.',
    false, true, false, 1.000, 5.00, 7)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Har kuni 4–5 porsiya va undan ko''p', 5, false, 1),
    (v_id, q_id, 4, 'Har kuni 2–3 porsiya', 4, false, 2),
    (v_id, q_id, 3, 'Kuniga 1 porsiya yoki haftada 4–5 kun', 3, false, 3),
    (v_id, q_id, 2, 'Haftada 1–3 kun', 2, false, 4),
    (v_id, q_id, 0, 'Deyarli iste''mol qilmayman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 8, 'q08_water_intake', 'nutrition', 2,
    'Kuniga o''rtacha qancha toza ichimlik suvi ichasiz (choy, qahva va gazli ichimliklardan tashqari)?',
    'Gidratatsiya darajasi va suv ichish odatini baholaydi.',
    false, true, false, 1.000, 5.00, 8)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, '2 litr va undan ko''p (8+ stakan)', 5, false, 1),
    (v_id, q_id, 4, '1,5 – 2 litr (6–7 stakan)', 4, false, 2),
    (v_id, q_id, 3, '1 – 1,5 litr (4–5 stakan)', 3, false, 3),
    (v_id, q_id, 2, '0,5 – 1 litr (2–3 stakan)', 2, false, 4),
    (v_id, q_id, 0, '0,5 litrdan kam', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 9, 'q09_fastfood_sugar', 'nutrition', 2,
    'Fastfud, qovurilgan yog''li taomlar, shirin gazli ichimliklar va ortiqcha shakarli mahsulotlarni qanchalik tez-tez iste''mol qilasiz?',
    'Trans-yog''lar, oddiy shakar va tuz yuklamasini teskari shkala bo''yicha o''lchaydi.',
    false, true, false, 1.000, 5.00, 9)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Deyarli hech qachon (oyiga 1–2 martadan kam)', 5, false, 1),
    (v_id, q_id, 4, 'Kamdan-kam (haftada 1 martadan kam)', 4, false, 2),
    (v_id, q_id, 3, 'Haftada 1–2 marta', 3, false, 3),
    (v_id, q_id, 2, 'Haftada 3–5 marta', 2, false, 4),
    (v_id, q_id, 0, 'Har kuni yoki kuniga bir necha marta', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  -- ===========================================================================
  -- DOMAIN 3: Uyqu sifati va rejimi (sleep) — Q10..Q12 (max 15)
  -- ===========================================================================
  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 10, 'q10_sleep_duration', 'sleep', 3,
    'Bir kecha-kunduzda o''rtacha necha soat uxlaysiz?',
    'Uyqu davomiyligi yoshga bog''liq fiziologik normaga (NSF/JSST tavsiyalari asosida) muvofiq yosh guruhlari jadvali orqali baholanadi.',
    false, true, true, 1.000, 5.00, 10)
  RETURNING id INTO q_id;
  -- Default score column holds adult baseline; authoritative score uses methodology_versions.age_scoring_rules
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 1, '5 soatdan kam', 0, false, 1),
    (v_id, q_id, 2, '5–6 soat', 2, false, 2),
    (v_id, q_id, 3, '6–7 soat', 4, false, 3),
    (v_id, q_id, 4, '7–8 soat', 5, false, 4),
    (v_id, q_id, 5, '8–9 soat', 5, false, 5),
    (v_id, q_id, 6, '9–10 soat', 3, false, 6),
    (v_id, q_id, 7, '10 soatdan ko''p', 1, false, 7),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 8);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 11, 'q11_sleep_quality', 'sleep', 3,
    'Ertalab uyg''onganingizda o''zingizni qanchalik tetik va dam olgan his qilasiz?',
    'Uyquning subyektiv tiklovchi sifatini va uyqu buzilishlari belgilarini baholaydi.',
    false, true, false, 1.000, 5.00, 11)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Har doim tetik va kuch-quvvatga to''la uyg''onaman', 5, false, 1),
    (v_id, q_id, 4, 'Ko''pincha tetik uyg''onaman', 4, false, 2),
    (v_id, q_id, 3, 'Ba''zan charchoq bilan uyg''onaman', 3, false, 3),
    (v_id, q_id, 2, 'Ko''pincha uyqum to''ymagan va lanj holatda uyg''onaman', 2, false, 4),
    (v_id, q_id, 0, 'Deyarli har kuni kuchli charchoq bilan uyg''onaman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 12, 'q12_sleep_schedule', 'sleep', 3,
    'Uyquga yotish va uyg''onish vaqtingiz barqarormi (uxlashdan oldin telefon/ekrandan foydalanishni ham inobatga olgan holda)?',
    'Sirkadian ritm barqarorligi va uyqu gigiyenasini baholaydi.',
    false, true, false, 1.000, 5.00, 12)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Ha, har kuni deyarli bir vaqtda (soat 23:00 gacha) yotaman va ekransiz uxlayman', 5, false, 1),
    (v_id, q_id, 4, 'Ko''pincha tartibga amal qilaman, dam olish kunlari biroz farq qiladi', 4, false, 2),
    (v_id, q_id, 3, 'O''rtacha, ko''pincha uxlashdan oldin telefon/ekranga qarayman', 3, false, 3),
    (v_id, q_id, 2, 'Ko''pincha yarim tundan keyin va turli vaqtlarda uxlayman', 2, false, 4),
    (v_id, q_id, 0, 'Uyqu tartibim mutlaqo yo''q (doimiy kech uxlash yoki uyqusizlik)', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  -- ===========================================================================
  -- DOMAIN 4: Zararli odatlar (harmful_habits) — Q13..Q15 (max 15)
  -- ===========================================================================
  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 13, 'q13_tobacco_nicotine', 'harmful_habits', 4,
    'Tamaki mahsulotlari (sigaret, elektron sigaret/veyp, nosvoy, chilim) iste''mol qilasizmi?',
    'Nikotin va tamaki mahsulotlaridan foydalanish chastotasini baholaydi (sezgir savol).',
    true, true, false, 1.000, 5.00, 13)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Yo''q, umuman iste''mol qilmayman', 5, false, 1),
    (v_id, q_id, 4, 'Ilgari iste''mol qilganman, lekin hozir butunlay tashlaganman', 4, false, 2),
    (v_id, q_id, 3, 'Juda kamdan-kam (oyiga 1–2 marta)', 3, false, 3),
    (v_id, q_id, 2, 'Haftada bir necha marta', 2, false, 4),
    (v_id, q_id, 0, 'Har kuni iste''mol qilaman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 14, 'q14_alcohol_use', 'harmful_habits', 4,
    'Spirtli ichimliklarni qanchalik tez-tez iste''mol qilasiz?',
    'Alkogol iste''moli bilan bog''liq xavf darajasini baholaydi (sezgir savol).',
    true, true, false, 1.000, 5.00, 14)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Umuman iste''mol qilmayman', 5, false, 1),
    (v_id, q_id, 4, 'Yiliga bir necha marta (faqat bayram/marosimlarda, juda kam)', 4, false, 2),
    (v_id, q_id, 3, 'Oyiga 1–2 marta', 3, false, 3),
    (v_id, q_id, 2, 'Haftada 1–2 marta', 2, false, 4),
    (v_id, q_id, 0, 'Haftada 3 marta va undan ko''p', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 15, 'q15_energy_drinks_stimulants', 'harmful_habits', 4,
    'Energetik ichimliklar, haddan tashqari ko''p kofein (kuniga 4+ finjon) yoki boshqa zararli stimulyatorlardan foydalanasizmi?',
    'Yurak-qon tomir va asab tizimiga ortiqcha yuklama beruvchi stimulyatorlar iste''molini o''lchaydi (sezgir savol).',
    true, true, false, 1.000, 5.00, 15)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Yo''q, umuman foydalanmayman', 5, false, 1),
    (v_id, q_id, 4, 'Juda kamdan-kam (oyiga 1–2 martadan kam)', 4, false, 2),
    (v_id, q_id, 3, 'Haftada 1–2 marta', 3, false, 3),
    (v_id, q_id, 2, 'Haftada 3–5 marta', 2, false, 4),
    (v_id, q_id, 0, 'Har kuni foydalanaman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  -- ===========================================================================
  -- DOMAIN 5: Ruhiy holat va kun tartibi (mental_wellbeing) — Q16..Q18 (max 15)
  -- ===========================================================================
  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 16, 'q16_stress_level', 'mental_wellbeing', 5,
    'So''nggi 1 oy davomida kuchli stress, asabiylik yoki ruhiy zo''riqishni qanchalik tez-tez his qildingiz?',
    'Subyektiv stress darajasi va psixoemotsional yuklamani baholaydi (sezgir savol).',
    true, true, false, 1.000, 5.00, 16)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Deyarli hech qachon, o''zimni xotirjam his qilaman', 5, false, 1),
    (v_id, q_id, 4, 'Kamdan-kam, va tezda o''zimni qo''lga olaman', 4, false, 2),
    (v_id, q_id, 3, 'Ba''zan (haftada 1–2 marta)', 3, false, 3),
    (v_id, q_id, 2, 'Ko''pincha (haftada 3–5 marta)', 2, false, 4),
    (v_id, q_id, 0, 'Deyarli har kuni doimiy stress holatidaman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 17, 'q17_emotional_recovery', 'mental_wellbeing', 5,
    'Stress va charchoqni yengish uchun sog''lom usullardan (ochiq havoda sayr, nafas mashqlari, xobbi, yaqinlar bilan muloqot) foydalanasizmi?',
    'Psixologik tiklanish (coping) ko''nikmalari va ijtimoiy qo''llab-quvvatlash darajasini baholaydi (sezgir savol).',
    true, true, false, 1.000, 5.00, 17)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Ha, muntazam foydalanaman va bu menga yaxshi yordam beradi', 5, false, 1),
    (v_id, q_id, 4, 'Ko''pincha foydalanaman', 4, false, 2),
    (v_id, q_id, 3, 'Ba''zan, vaqt topganimda', 3, false, 3),
    (v_id, q_id, 2, 'Kamdan-kam, odatda charchoqni ichimda saqlayman', 2, false, 4),
    (v_id, q_id, 0, 'Yo''q, dam olish va tiklanishga umuman vaqt ajratmayman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 18, 'q18_daily_routine_screen', 'mental_wellbeing', 5,
    'Ish/o''qish va dam olish o''rtasidagi muvozanatni hamda bo''sh vaqtdagi smartfon/ijtimoiy tarmoq vaqtini nazorat qila olasizmi?',
    'Kun tartibi intizomi va raqamli gigiyena muvozanatini o''lchaydi.',
    false, true, false, 1.000, 5.00, 18)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Ha, kun tartibim aniq va bo''sh vaqtimda ekranga 2 soatdan kam vaqt sarflayman', 5, false, 1),
    (v_id, q_id, 4, 'Ko''pincha muvozanatni saqlayman (bo''sh vaqtda ekran 2–3 soat)', 4, false, 2),
    (v_id, q_id, 3, 'O''rtacha (ba''zan ish/o''qish va ekran vaqti me''yoridan oshib ketadi)', 3, false, 3),
    (v_id, q_id, 2, 'Qiyin, bo''sh vaqtimning katta qismi telefonda o''tadi (4–6 soat)', 2, false, 4),
    (v_id, q_id, 0, 'Kun tartibi yo''q, dam olish va ekran vaqtini umuman nazorat qila olmayman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  -- ===========================================================================
  -- DOMAIN 6: Motivatsiya (motivation) — Q19..Q20 (max 10)
  -- ===========================================================================
  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 19, 'q19_change_readiness', 'motivation', 6,
    'Sog''lig''ingizni yaxshilash va sog''lom odatlarni (sport, to''g''ri ovqatlanish, uyqu rejimi) hayotingizga tatbiq etishga qanchalik tayyorsiz?',
    'Xulq-atvorni o''zgartirishga ichki tayyorlik (Transtheoretical Model asosida) darajasini baholaydi.',
    false, true, false, 1.000, 5.00, 19)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Allaqachon amal qilyapman va yanada rivojlantirishga tayyorman', 5, false, 1),
    (v_id, q_id, 4, 'Juda yuqori, bugunoq 7/30 kunlik rejani boshlashga tayyorman', 4, false, 2),
    (v_id, q_id, 3, 'Qiziqishim bor, kichik qadamlardan boshlab ko''rmoqchiman', 3, false, 3),
    (v_id, q_id, 2, 'O''ylab yuribman, lekin hozircha boshlashga qiynalyapman', 2, false, 4),
    (v_id, q_id, 0, 'Hozircha o''zgarish kiritish niyatim yo''q', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 20, 'q20_preventive_awareness', 'motivation', 6,
    'Profilaktik tibbiy ko''rikdan o''tish va sog''lom turmush tarzi haqida ishonchli ma''lumotlarga amal qilishga munosabatingiz qanday?',
    'Profilaktik tibbiy madaniyat va o''z salomatligiga mas''uliyat darajasini baholaydi.',
    false, true, false, 1.000, 5.00, 20)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Har yili profilaktik ko''rikdan o''taman va ilmiy asoslangan tavsiyalarga amal qilaman', 5, false, 1),
    (v_id, q_id, 4, '1–2 yilda bir ko''rikdan o''taman, salomatligimni kuzatib boraman', 4, false, 2),
    (v_id, q_id, 3, 'Faqat biror noqulaylik sezganda murojaat qilaman, lekin foydali ma''lumotlarni o''qiyman', 3, false, 3),
    (v_id, q_id, 2, 'Kamdan-kam e''tibor beraman', 2, false, 4),
    (v_id, q_id, 0, 'Umuman e''tibor bermayman va shifokorga bormayman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  -- ===========================================================================
  -- RECOMMENDATIONS SEED: 6 General + 18 Domain × Level (DB-driven, editable)
  -- ===========================================================================
  INSERT INTO public.recommendations (methodology_version_id, scope, domain, target_level, title_uz, body_uz, action_tips_uz, medical_note_uz, sort_order) VALUES
    -- General recommendations (6 areas)
    (v_id, 'general', 'physical_activity', 'all', 'Kundalik harakat — salomatlik poydevori',
      'Haftasiga kamida 150 daqiqa o''rtacha jismoniy faollik va har kuni piyoda yurish yurak-qon tomir va tayanch-harakat tizimini mustahkamlaydi.',
      '["Har 1 soat o''tirishdan so''ng 5 daqiqa turib yengil harakatlaning", "Lift o''rniga zinadan foydalaning", "Haftasiga 2 marta yengil kuch va cho''zilish mashqlarini qo''shing"]'::jsonb,
      'Yurak, qon bosimi yoki bo''g''im kasalliklaringiz bo''lsa, mashqlar yuklamasini shifokor bilan kelishing.', 1),
    (v_id, 'general', 'nutrition', 'all', 'Muvozanatli va muntazam ovqatlanish',
      'Meva-sabzavotlar, toza suv va muntazam ovqatlanish tartibi energiya darajasini barqaror saqlaydi va metabolik kasalliklar xavfini kamaytiradi.',
      '["Har ovqatda likopchangizning yarmini sabzavot va ko''katlar bilan to''ldiring", "Kuniga 6–8 stakan toza ichimlik suvi ichishni odat qiling", "Kechki ovqatni uxlashdan kamida 2–3 soat oldin iste''mol qiling"]'::jsonb,
      'Qandli diabet, buyrak yoki oshqozon-ichak kasalliklarida individual parhezni shifokor-diyetolog belgilaydi.', 2),
    (v_id, 'general', 'sleep', 'all', 'Sifatli va yoshga mos uyqu gigiyenasi',
      'Barqaror uyqu vaqti va yosh me''yoriga mos uyqu davomiyligi immunitet, xotira va ruhiy barqarorlikni tiklaydi.',
      '["Har kuni bir xil vaqtda yotish va uyg''onishga harakat qiling", "Uxlashdan 45 daqiqa oldin smartfon va televizorni o''chiring", "Yotoqxonani salqin, qorong''i va shamollatilgan holda saqlang"]'::jsonb,
      'Uzoq davom etuvchi uyqusizlik yoki xurrak/nafas to''xtashi belgilari bo''lsa, mutaxassisga murojaat qiling.', 3),
    (v_id, 'general', 'harmful_habits', 'all', 'Zararli odatlardan butunlay voz kechish',
      'Tamaki, veyp, nosvoy, alkogol va energetik ichimliklardan saqlanish uzoq umr va sog''lom kelajakning muhim omilidir.',
      '["Energetik ichimliklar o''rniga suv, ko''k choy yoki yangi mevalarni tanlang", "Tamaki yoki nikotindan qutulishda kunlik qo''zg''atuvchi holatlarni aniqlang", "Yaqinlaringizdan qo''llab-quvvatlash so''rang"]'::jsonb,
      'Nikotin yoki alkogolga kuchli qaramlik bo''lsa, narkolog yoki oilaviy shifokor yordamidan foydalaning.', 4),
    (v_id, 'general', 'mental_wellbeing', 'all', 'Stressni boshqarish va kun tartibi muvozanati',
      'Ruhiy osoyishtalik, ish va dam olish chegarasi hamda ekran vaqtini nazorat qilish charchoq va asabiylikni kamaytiradi.',
      '["Kuniga 5–10 daqiqa sekin va chuqur nafas mashqini bajaring", "Bo''sh vaqtingizda ijtimoiy tarmoqlarga kunlik limit qo''ying", "Haftasiga kamida bir marta tabiat qo''ynida yoki yaqinlar bilan jonli vaqt o''tkazing"]'::jsonb,
      'Uzoq muddatli tushkunlik, xavotir yoki kuchli ruhiy zo''riqishda psixolog yoki shifokorga murojaat qiling.', 5),
    (v_id, 'general', 'motivation', 'all', 'Kichik qadamlar orqali barqaror odatlar',
      'Muvaffaqiyat keskin cheklovlarda emas, balki har kuni bajariladigan kichik va tizimli odatlarda yotadi.',
      '["Bir vaqtda atigi 1–2 ta aniq kichik maqsad belgilang", "7 kunlik rejadagi vazifalarni har kecha belgilab boring", "Yilda 1 marta profilaktik tibbiy ko''rikdan o''tishni rejalashtiring"]'::jsonb,
      'Har qanday jiddiy o''zgarishni surunkali holatingizga moslab bosqichma-bosqich kiriting.', 6),

    -- Domain-specific: physical_activity
    (v_id, 'domain', 'physical_activity', 'needs_attention', 'Jismoniy faollikni xavfsiz va yumshoq boshlang',
      'Hozirgi jismoniy faollik darajangiz past. Keskin yuklama o''rniga kuniga 15–20 daqiqa sokin piyoda yurish va 5 daqiqalik bo''g''im mashqlaridan boshlash eng xavfsiz yo''ldir.',
      '["Birinchi haftada har kuni kamida 15–20 daqiqa ochiq havoda piyoda yuring", "Ertalab 5 daqiqa bo''yin, yelka va bel uchun yengil chigalyozdi qiling", "Har 60 daqiqa o''tirganda turib 2 daqiqa xona bo''ylab yuring"]'::jsonb,
      'Uzoq tanaffusdan so''ng jismoniy mashqni boshlashda yurak urishi va nafasga e''tibor bering; noqulaylik sezsangiz to''xtating va shifokor bilan maslahatlashing.', 10),
    (v_id, 'domain', 'physical_activity', 'medium', 'Jismoniy faollikni haftasiga 150 daqiqaga yetkazing',
      'Bazaviy harakatchanligingiz bor, endi uni muntazam tizimga solish va haftasiga 2 marta mushaklarni mustahkamlovchi mashqlar qo''shish yaxshi samara beradi.',
      '["Kunlik piyoda yurishni 35–45 daqiqaga oshiring", "Haftada 3 kun 30 daqiqalik faol mashg''ulot (tez yurish, yugurish yoki suzish) belgilang", "Haftada 2 marta 15 daqiqalik tana vazni bilan mashqlar bajaring"]'::jsonb,
      'Yuklamani haftasiga 10–15% dan ortiq oshirmang.', 11),
    (v_id, 'domain', 'physical_activity', 'high', 'Yuqori jismoniy faollikni muvozanatli saqlang',
      'Jismoniy faollik ko''rsatkichingiz a''lo darajada! Mushaklar tiklanishi, cho''zilish va haddan tashqari zo''riqishning oldini olishga e''tibor qarating.',
      '["Har mashg''ulotdan keyin 5–10 daqiqa cho''zilish (stretching) bajaring", "Haftasiga kamida 1–2 kun faol dam olish (yengil sayr) ajrating", "Mashq turlarini xilma-xil qilib (aerob + kuch + egiluvchanlik) davom eting"]'::jsonb,
      'Jarohatlarning oldini olish uchun qizib olish (warm-up) bosqichini o''tkazib yubormang.', 12),

    -- Domain-specific: nutrition
    (v_id, 'domain', 'nutrition', 'needs_attention', 'Ovqatlanish tartibi va suv rejimini tiklash',
      'Ovqatlanish madaniyati yo''nalishingiz ustuvor e''tibor talab qiladi. Nonushta qilish, toza suv ichish va fastfud/shakarli ichimliklarni bosqichma-bosqich kamaytirishdan boshlang.',
      '["Ertalab uyg''ongach 1 stakan iliq suv iching va yengil nonushta qiling", "Har kuni kamida 2 ta yangi meva yoki sabzavot salatini taomnomaga qo''shing", "Shirin gazli ichimliklar va fastfudni avval haftasiga 1–2 martagacha kamaytiring"]'::jsonb,
      'Oshqozon-ichak, qandli diabet yoki vazn bilan bog''liq muammolarda shifokor tavsiyasiga tayaning.', 20),
    (v_id, 'domain', 'nutrition', 'medium', 'Taomnomani meva-sabzavot va suv bilan boyiting',
      'Ovqatlanish odatlaringiz o''rtacha darajada. Meva-sabzavot porsiyalarini oshirish va kechki ovqatni yengillashtirish energiyangizni sezilarli oshiradi.',
      '["Kuniga kamida 1,5–2 litr toza suv ichish uchun eslatma qo''ying", "Tushlik va kechki ovqatda yangi sabzavot va ko''katlarni majburiy qo''shing", "Qovurilgan taomlarning bir qismini bug''da yoki pechda pishirilgan taomlarga almashtiring"]'::jsonb,
      'Kundalik tuz iste''molini 5 grammdan oshirmaslik tavsiya etiladi.', 21),
    (v_id, 'domain', 'nutrition', 'high', 'Sog''lom ovqatlanish madaniyatingizni saqlab qoling',
      'Ovqatlanish tartibingiz va mahsulot tanlovingiz juda yaxshi. Mavsumiy mahalliy meva-sabzavotlar va oqsil-kletchatka muvozanatini davom ettiring.',
      '["Mavsumiy mahalliy sabzavotlar, dukkaklilar va yong''oqlarni xilma-xil iste''mol qiling", "Suv ichish va muntazam ovqatlanish maromini dam olish kunlari ham saqlang", "Oila a''zolaringiz bilan sog''lom taom retseptlarini ulashing"]'::jsonb,
      'Profilaktik qon tahlillari (vitamin D, temir, glyukoza) orqali holatingizni yilda 1 marta tekshiring.', 22),

    -- Domain-specific: sleep
    (v_id, 'domain', 'sleep', 'needs_attention', 'Uyqu rejimi va sifatini tiklash — ustuvor qadam',
      'Uyqu davomiyligi yoki tartibingiz me''yordan chetga chiqqan. Barqaror yotish vaqti va ekransiz kechki tayyorgarlik 7 kun ichida sezilarli yaxshilanish beradi.',
      '["Yotish va uyg''onish vaqtingizni qat''iy belgilang (imkon qadar 23:00 gacha)", "Uxlashdan 1 soat oldin smartfonni boshqa joyga qo''ying", "Soat 16:00 dan keyin achchiq choy, qahva va kofeinli ichimliklarni cheklang"]'::jsonb,
      'Surunkali uyqusizlik 3 haftadan ortiq davom etsa, shifokor-somnolog yoki terapevtga murojaat qiling.', 30),
    (v_id, 'domain', 'sleep', 'medium', 'Uyqu gigiyenasini barqarorlashtiring',
      'Uyqu ko''rsatkichingiz o''rtacha, lekin dam olish kunlaridagi tartib buzilishi va kechki ekran vaqti tiklanish sifatini pasaytirishi mumkin.',
      '["Dam olish kunlari ham uyg''onish vaqtini 1 soatdan ortiq kechiktirmang", "Uxlashdan oldin xonani 10 daqiqa shamollating", "Kechki 15 daqiqa sokin kitob o''qish yoki nafas mashqini odat qiling"]'::jsonb,
      'Yosh guruhingizga mos uyqu soatini (o''smirlar 8–10, kattalar 7–9, 60+ 7–8 soat) mo''ljal qiling.', 31),
    (v_id, 'domain', 'sleep', 'high', 'Sifatli uyqu rejimingizni asrang',
      'Uyqu sifati va sirkadian ritmingiz a''lo darajada. Ushbu barqarorlik sog''lig''ingiz uchun kuchli tayanch bo''lib xizmat qiladi.',
      '["Hozirgi uyqu jadvalingiz va ekransiz kechki odatingizni saqlab qoling", "Stressli kunlarda ham uyqu soatini qisqartirmaslikka e''tibor bering"]'::jsonb,
      'Ertalabki quyosh nuri sirkadian ritmni yanada mustahkamlaydi.', 32),

    -- Domain-specific: harmful_habits
    (v_id, 'domain', 'harmful_habits', 'needs_attention', 'Zararli odatlarni kamaytirish va to''xtatish rejasi',
      'Tamaki, alkogol yoki energetik ichimliklar sog''lig''ingizga jiddiy xavf tug''dirmoqda. Kichik, aniq cheklovlar va mutaxassis ko''magi orqali ulardan xalos bo''lish mumkin.',
      '["Bugundan energetik ichimliklarni suv yoki ko''k choyga almashtiring", "Tamaki/nikotin iste''mol qilinadigan vaziyatlarni yozib chiqing va muqobil harakat (sayr, suv) tanlang", "Oilaviy shifokor yoki mutaxassis bilan bosqichma-bosqich tashlash rejasini tuzing"]'::jsonb,
      'Nikotin yoki alkogolga bog''liqlikda tibbiy maslahat jarayonni ancha oson va xavfsiz qiladi.', 40),
    (v_id, 'domain', 'harmful_habits', 'medium', 'Qolgan zararli odatlardan to''liq voz keching',
      'Vaqti-vaqti bilan uchraydigan zararli odatlarni butunlay to''xtatish yurak, uyqu va umumiy quvvatingizga tezda ijobiy ta''sir ko''rsatadi.',
      '["30 kunlik «zararli odatlarsiz sinov» e''lon qiling", "Kofeinni kuniga 1–2 finjon bilan cheklang va kechqurun ichmang", "Bayram va davralarda alkogolsiz foydali ichimliklarni tanlang"]'::jsonb,
      'Tashlash davrida charchoq yoki asabiylik sezilsa, suv ichish va qisqa sayr yordam beradi.', 41),
    (v_id, 'domain', 'harmful_habits', 'high', 'Zararli odatlardan xoli turmush tarzi — katta yutuq',
      'Siz zararli odatlardan xolisiz! Bu ko''plab surunkali kasalliklarning oldini olishda eng katta ustunlikdir.',
      '["Passiv chekish (tutunli xonalar) muhitidan ham uzoqroq bo''ling", "Atrofdagilar va yoshlarga shaxsiy namunangiz bilan ijobiy ta''sir ko''rsating"]'::jsonb,
      'Sog''lom odatlaringizni saqlab qoling.', 42),

    -- Domain-specific: mental_wellbeing
    (v_id, 'domain', 'mental_wellbeing', 'needs_attention', 'Stress yuklamasini pasaytirish va raqamli dam olish',
      'Yuqori stress yoki tartibsiz kun tartibi ruhiy va jismoniy quvvatingizni tez sarflaydi. Har kuni qisqa tiklanish pauzalari va ekran cheklovi kiritish zarur.',
      '["Har kuni ertalab va kechqurun 5 daqiqa 4-4-6 chuqur nafas mashqini bajaring", "Smartfonda ijtimoiy tarmoqlarga kunlik vaqt chegarasi o''rnating", "Kun davomida 15 daqiqa telefonsiz ochiq havoda sokin sayr qiling"]'::jsonb,
      'Doimiy xavotir, uyqusizlik yoki ruhiy charchoq 2 haftadan ortiq davom etsa, psixolog yoki shifokor bilan maslahatlashing.', 50),
    (v_id, 'domain', 'mental_wellbeing', 'medium', 'Ish, dam olish va ekran vaqti muvozanatini kuchaytiring',
      'Ruhiy barqarorligingiz o''rtacha darajada. Dam olish soatlarini oldindan rejalashtirish va sog''lom tiklanish usullarini ko''paytirish samaradorligingizni oshiradi.',
      '["Ish/o''qish tugagandan so''ng 30 daqiqa «ekransiz o''tish vaqti» ajrating", "Haftasiga 2 marta sevimli xobbi yoki yaqinlar bilan uchrashuv rejalashtiring", "Kechki payt ertangi kun uchun 3 ta asosiy vazifani yozib qo''ying"]'::jsonb,
      'Jismoniy harakat va sifatli uyqu stress gormonlarini tabiiy ravishda kamaytiradi.', 51),
    (v_id, 'domain', 'mental_wellbeing', 'high', 'Ruhiy muvozanat va kun tartibingiz namuna',
      'Stressni sog''lom boshqarish va kun tartibini saqlash ko''nikmangiz yuqori darajada.',
      '["Hozirgi dam olish va raqamli gigiyena odatlaringizni davom ettiring", "Yuklama ortgan davrlarda ham nafas mashqi va sayrni qoldirmang"]'::jsonb,
      'Profilaktik dam olish uzoq muddatli charchoq (burnout) ning oldini oladi.', 52),

    -- Domain-specific: motivation
    (v_id, 'domain', 'motivation', 'needs_attention', 'Kichik va oson maqsaddan boshlang',
      'Katta rejalardan cho''chimang — eng oddiy bitta odatni (masalan, kuniga 10 daqiqa yurish yoki 1 stakan qo''shimcha suv) 7 kun davomida bajarish ichki ishonchni uyg''otadi.',
      '["Faqat bitta eng oson vazifani tanlab 7 kun ketma-ket bajaring", "Bajarilgan vazifalarni kabinetingizda belgilab boring", "Yiliga 1 marta bazaviy profilaktik ko''rikni taqvimga yozib qo''ying"]'::jsonb,
      'Sog''lig''ingizga kiritilgan har bir kichik e''tibor uzoq muddatda katta foyda beradi.', 60),
    (v_id, 'domain', 'motivation', 'medium', 'Qiziqishingizni tizimli 30 kunlik odatga aylantiring',
      'Sizda o''zgarishga tayyorlik mavjud. Endi uni aniq 7 kunlik va 30 kunlik jadval bilan mustahkamlash vaqti keldi.',
      '["7 kunlik rejani bugunoq boshlang va har kuni kamida 80% vazifani bajaring", "Do''stingiz yoki oila a''zongiz bilan birgalikda mashq/sayr qiling", "30 kundan keyin testni qayta topshirib o''sishni solishtiring"]'::jsonb,
      'Muntazam kuzatuv motivatsiyani yuqori saqlaydi.', 61),
    (v_id, 'domain', 'motivation', 'high', 'Yuqori motivatsiya va profilaktik madaniyat',
      'Sog''lig''ingizga mas''uliyatli yondashuvingiz yuqori! 30 kunlik rejani zaifroq domenlaringizni kuchaytirishga yo''naltiring.',
      '["Eng past ball olgan 1–3 yo''nalishga asosiy e''tiborni qarating", "Har 3 oyda STTI indeksingizni qayta tekshirib dinamikani kuzating"]'::jsonb,
      'Yillik profilaktik tibbiy ko''rik odatingizni saqlab qoling.', 62);

  -- ===========================================================================
  -- PLAN TEMPLATES SEED: 7-Day Weekly Plan (Days 1..7) + 30-Day Monthly Plan (Weeks 1..4)
  -- Stored in DB so admins can edit templates without code changes
  -- ===========================================================================
  INSERT INTO public.plan_templates (
    methodology_version_id, plan_type, domain, fitness_tier, age_band, day_or_week_number,
    title_uz, goal_uz, exercise_uz, nutrition_uz, rest_sleep_uz, tasks_uz, expected_result_uz, safety_note_uz
  ) VALUES
    -- 7-day base plan (Days 1..7)
    (v_id, 'weekly', NULL, 'all', 'all', 1,
      '1-kun: Boshlang''ich ritm va suv balansi',
      'Sog''lom odatlarni yumshoq boshlash va kundalik suv hamda piyoda yurish ritmini yo''lga qo''yish.',
      '20–30 daqiqa ochiq havoda o''rtacha sur''atda piyoda yurish + 5 daqiqa yengil bo''g''im chigalyozdisi.',
      'Ertalab 1 stakan toza suv, to''yimli nonushta va tushlikda yangi sabzavot salati qo''shing.',
      'Soat 22:30 gacha ekranlarni cheklab, yosh me''yoringizga mos uyqu soatini rejalashtiring.',
      '["Ertalab 1 stakan toza suv ichish", "Kamida 20 daqiqa piyoda yurish", "Tushlikka yangi sabzavot/ko''kat qo''shish", "Uxlashdan 45 daqiqa oldin telefonni qo''yib qo''yish"]'::jsonb,
      'Birinchi kun yakunida tana faollashadi va sog''lom tartibga psixologik tayyorlik shakllanadi.',
      'Surunkali kasallik yoki bo''g''im og''rig''i bo''lsa, yurish sur''atini qulay darajada saqlang.'),

    (v_id, 'weekly', NULL, 'all', 'all', 2,
      '2-kun: Harakatni faollashtirish va shakar cheklovi',
      'Uzoq o''tirishni qisqartirish hamda shirin gazli ichimlik va fastfudni foydali muqobilga almashtirish.',
      '10 daqiqa ertalabki gimnastika + kun davomida har 1 soatda 3 daqiqalik turib cho''zilish + 25 daqiqa yurish.',
      'Shirin ichimliklar o''rniga toza suv yoki shakar qo''shilmagan ko''k choy; kuniga 2 porsiya meva.',
      'Kun o''rtasida 5 daqiqa ko''zlarni dam oldirish va chuqur nafas mashqi; bir xil vaqtda uxlash.',
      '["Ertalab 10 daqiqa yengil badantarbiya", "Shirin gazli ichimlik va fastfuddan tiyilish", "Kuniga kamida 1,5 litr toza suv ichish", "5 daqiqa chuqur nafas mashqini bajarish"]'::jsonb,
      'Kun davomidagi lanjlik kamayadi va qon shakaridagi keskin tebranishlar pasayadi.',
      'Har qanday mashqda bosh aylanishi yoki og''riq sezilsa darhol to''xtang.'),

    (v_id, 'weekly', NULL, 'all', 'all', 3,
      '3-kun: Mushaklarni mustahkamlash va uyqu gigiyenasi',
      'Asosiy mushak guruhlarini yoshga mos xavfsiz mashqlar bilan faollashtirish va uyqu sifatini oshirish.',
      '15–20 daqiqa tana vazni bilan xavfsiz mashqlar (devorga tayanib/polga otjimaniya, yarim o''tirib-turish, cho''zilish) + 20 daqiqa sayr.',
      'Oqsilga boy nonushta (tuxum/tvorog/dukkakli), 3–4 porsiya meva-sabzavot, kechki ovqat uxlashdan 3 soat oldin.',
      'Soat 16:00 dan keyin kofein ichmaslik; yotoqxonani uxlashdan 10 daqiqa oldin shamollatish.',
      '["15 daqiqa yoshga mos mushak va cho''zilish mashqi", "Kechki ovqatni uxlashdan 2–3 soat oldin yeyish", "Soat 16:00 dan keyin kofeindan tiyilish", "Xonani shamollatib o''z vaqtida uxlash"]'::jsonb,
      'Mushak tonusi oshadi va ertalabki tetiklik sezilarli yaxshilanadi.',
      '60+ yoshdagilar va jismoniy tayyorgarligi past foydalanuvchilar mashqlarni stulga tayanib yumshoq bajaradi.'),

    (v_id, 'weekly', NULL, 'all', 'all', 4,
      '4-kun: Ruhiy tiklanish va raqamli gigiyena',
      'Stress darajasini pasaytirish, ekran vaqtini qisqartirish va ovqatlanish muntazamligini saqlash.',
      '30 daqiqa ochiq havoda sokin, telefonsiz sayr + 5 daqiqa yelka va bel cho''zilish mashqlari.',
      '3 ta asosiy ovqatni o''z vaqtida iste''mol qilish, tuz va qovurilgan yog''li taomlarni kamaytirish.',
      'Bo''sh vaqtda ijtimoiy tarmoqlarni 1–2 soatgacha cheklash; kechqurun sokin mutolaa yoki oilaviy suhbat.',
      '["30 daqiqa telefonsiz ochiq havoda sayr", "3 mahal asosiy ovqatni o''z vaqtida yeyish", "Bo''sh vaqtdagi ekran vaqtini cheklash", "Kechqurun 10 daqiqa stressni kamaytiruvchi mashg''ulot"]'::jsonb,
      'Asab tizimi dam oladi, diqqat va kayfiyat barqarorlashadi.',
      'Agar kuchli stress yoki uyqusizlik bo''lsa, mutaxassis maslahatini oling.'),

    (v_id, 'weekly', NULL, 'all', 'all', 5,
      '5-kun: Aerob faollik va vitaminli taomnoma',
      'Yurak-qon tomir chidamliligini oshirish va meva-sabzavot porsiyasini JSST me''yoriga yaqinlashtirish.',
      '30–40 daqiqa tez yurish, velosiped, suzish yoki yengil yugurish (suhbatlasha oladigan qulay nafas sur''atida).',
      'Kun davomida 4 porsiya meva-sabzavot va ko''katlar; kamida 6–8 stakan toza suv.',
      'Kechki ovqatdan keyin 10 daqiqa sekin yurish, so''ngra barqaror vaqtda ekransiz uxlash.',
      '["30+ daqiqa o''rtacha intensivlikda aerob harakat", "Kamida 4 porsiya meva va sabzavot iste''mol qilish", "6–8 stakan toza suv ichish", "Zararli odatlardan (tamaki/energetik) to''liq tiyilish"]'::jsonb,
      'Energiya darajasi ko''tariladi va jismoniy chidamlilik mustahkamlanadi.',
      'Yurak urishi haddan tashqari tezlashsa sur''atni pasaytiring.'),

    (v_id, 'weekly', NULL, 'all', 'all', 6,
      '6-kun: Faol dam olish va ijtimoiy qo''llab-quvvatlash',
      'Oila yoki do''stlar bilan faol dam olish orqali sog''lom turmush tarzidan zavq olish.',
      '40–50 daqiqa bog''da/tabiatda sayr, stol tennisi, badminton yoki sevimli xavfsiz harakatli mashg''ulot.',
      'Uyda tayyorlangan sog''lom taom (bug''da, qaynatilgan yoki dimlangan), shirinlik o''rniga meva va yong''oq.',
      'Dam olish kunida ham uyg''onish vaqtini 1 soatdan ortiq surmaslik; tushdan keyin qisqa sokin dam olish.',
      '["Oila/do''stlar bilan 40 daqiqa ochiq havoda faol vaqt", "Uyda tayyorlangan sog''lom va yengil taom iste''mol qilish", "Uyqu rejimini buzmaslik", "Hafta davomida o''zingizdagi ijobiy o''zgarishlarni qayd etish"]'::jsonb,
      'Sog''lom odatlar majburiyat emas, yoqimli turmush tarziga aylana boshlaydi.',
      'Ochiq havoda ob-havoga mos kiyining va suv olib yuring.'),

    (v_id, 'weekly', NULL, 'all', 'all', 7,
      '7-kun: Hafta sarhisobi va 30 kunlik rejaga o''tish',
      'Birinchi hafta natijalarini tahlil qilish, eng qiyin bo''lgan 1 odatni moslashtirish va tizimli 30 kunlik bosqichga tayyorlanish.',
      '20–30 daqiqa yengil sayr + 10 daqiqa butun tana uchun yumshoq cho''zilish (stretching).',
      'Keyingi hafta uchun meva, sabzavot va foydali mahsulotlar ro''yxatini tuzish; suv rejimini davom ettirish.',
      'To''liq tiklovchi uyqu va kelasi hafta uchun sokin kun tartibi jadvalini belgilash.',
      '["20–30 daqiqa sayr va 10 daqiqa cho''zilish", "Keyingi hafta uchun sog''lom mahsulotlar rejasini tuzish", "7 kunlik rejadagi barcha bajarilgan vazifalarni ko''rib chiqish", "30 kunlik rejaning 1-haftasiga tayyorlanish"]'::jsonb,
      '7 kunlik baza shakllanadi — kunlik tartib, suv, harakat va uyquda dastlabki barqarorlikka erishiladi.',
      'Sog''lig''ingizda biror noqulaylik sezsangiz, keyingi bosqichdan oldin shifokor bilan maslahatlashing.'),

    -- 30-day Monthly Plan (Weeks 1..4)
    (v_id, 'monthly', NULL, 'all', 'all', 1,
      '1-hafta: Bazaviy sog''lom odatlarni shakllantirish',
      'Kunlik suv rejimi, barqaror uyqu vaqti va minimal piyoda yurish odatini uzluksiz yo''lga qo''yish.',
      'Har kuni 20–30 daqiqa piyoda yurish va ertalab 5–10 daqiqa bo''g''imlarni qizdirish mashqlari.',
      'Nonushtani qoldirmaslik, kuniga kamida 1,5 litr suv ichish va har kuni 2+ porsiya meva-sabzavot qo''shish.',
      'Haftaning kamida 6 kunida belgilangan bir xil vaqtda yotish va uxlashdan 45 daqiqa oldin ekransiz qolish.',
      '["7 kun davomida nonushta va suv rejimini saqlash", "Kamida 5 kun 20–30 daqiqa piyoda yurish", "Kamida 5 kecha ekransiz uyqu gigiyenasiga amal qilish", "Eng past 3 yo''nalishdan 1 tasida kunlik kichik qadam qo''shish"]'::jsonb,
      'Birinchi hafta oxirida tanada barqaror kunlik marom va energiya o''sishi seziladi.',
      'Boshlang''ich yuklamani keskin oshirmang; surunkali kasalliklarda shifokor tavsiyasiga amal qiling.'),

    (v_id, 'monthly', NULL, 'all', 'all', 2,
      '2-hafta: Jismoniy faollikni bosqichma-bosqich oshirish',
      'Haftalik aerob faollikni 120–150 daqiqaga yaqinlashtirish, o''tirish vaqtini qisqartirish va mushak mashqlarini kiritish.',
      'Haftada 3–4 kun 30 daqiqalik faol yurish/sport + 2 kun 15 daqiqalik yoshga mos kuch va cho''zilish mashqlari.',
      'Mashq kunlarida yetarli suv va sifatli oqsil (dukkaklilar, baliq, tovuq, sut mahsulotlari) iste''mol qilish.',
      'Mashqlardan so''ng tiklanish uchun sifatli uyqu va har 1 soat o''tirganda 3 daqiqa harakat pauzasi.',
      '["Haftada 3–4 marta 30 daqiqalik faol mashg''ulot bajarish", "Haftada 2 marta yoshga mos mushak/cho''zilish mashqini bajarish", "Uzoq o''tirishda har soatda qisqa tanaffus qilish", "Hafta oxirida yurak va bo''g''im holatingizni baholash"]'::jsonb,
      'Chidamlilik, kayfiyat va kundalik ish qobiliyati sezilarli yaxshilanadi.',
      'Qon bosimi, yurak yoki umurtqa muammolari bo''lsa, faqat shifokor ruxsat etgan mashqlarni tanlang.'),

    (v_id, 'monthly', NULL, 'all', 'all', 3,
      '3-hafta: Ovqatlanish madaniyati, zararli odatlar va kun tartibi',
      'Taomnomani to''liq muvozanatlash, zararli odatlarni (fastfud, shakar, energetik, tamaki) cheklash va stressni boshqarish.',
      '2-haftadagi jismoniy faollik darajasini saqlab qolish (haftada 150 daqiqa atrofida).',
      'Kuniga 4 porsiya meva-sabzavot, 1,5–2 litr suv, kechki ovqatni yengillashtirish, fastfud va ortiqcha shakarni maksimal cheklash.',
      'Kuniga 10 daqiqa stressni tushiruvchi nafas/sayr amaliyoti va bo''sh vaqtdagi ekran vaqtini nazorat qilish.',
      '["Kamida 5 kun 3–4 porsiya meva-sabzavot iste''mol qilish", "Hafta davomida fastfud, gazli va energetik ichimliklardan voz kechish", "Har kuni 10 daqiqa ruhiy tiklanish (nafas/sayr) ajratish", "Bo''sh vaqtda smartfon vaqtini me''yorda ushlash"]'::jsonb,
      'Hazm tizimi, uyqu chuqurligi va ruhiy xotirjamlik sezilarli yaxshilanadi.',
      'Zararli odatlardan voz kechishda qiyinchilik tug''ilsa, oilaviy shifokordan yordam so''rang.'),

    (v_id, 'monthly', NULL, 'all', 'all', 4,
      '4-hafta: Natijalarni mustahkamlash va qayta baholash',
      '3 hafta davomida shakllangan sog''lom odatlarni doimiy turmush tarziga aylantirish va o''sishni o''lchash.',
      'Haftasiga 150+ daqiqa yoqimli va barqaror jismoniy faollik (aerob + kuch + egiluvchanlik muvozanati).',
      'Barqaror 3 mahal sog''lom taomnoma, suv rejimi va mavsumiy foydali mahsulotlar muvozanatini saqlash.',
      'Barqaror uyqu rejimi, hafta yakunida dam olish va yillik profilaktik tibbiy ko''rikni rejalashtirish.',
      '["Haftalik 150 daqiqa harakat rejasini to''liq yakunlash", "Uyqu, suv va meva-sabzavot odatlarini uzluksiz saqlash", "Yillik profilaktik tibbiy ko''rik sanasini belgilash", "30 kun yakunida STTI testini qayta topshirib natijani taqqoslash"]'::jsonb,
      '30 kun yakunida barqaror sog''lom odatlar tizimi shakllanadi va qayta testda real o''sishni ko''rish mumkin bo''ladi.',
      'Ushbu reja umumiy profilaktik qo''llanma bo''lib, tibbiy davolash o''rnini bosmaydi.');

  -- Domain-priority micro-modules for dynamic plan personalization (weekly & monthly)
  INSERT INTO public.plan_templates (
    methodology_version_id, plan_type, domain, fitness_tier, age_band, day_or_week_number,
    title_uz, goal_uz, exercise_uz, nutrition_uz, rest_sleep_uz, tasks_uz, expected_result_uz, safety_note_uz
  ) VALUES
    (v_id, 'weekly', 'physical_activity', 'all', 'all', 1,
      'Ustuvor fokus: Jismoniy faollik',
      'Kunlik qadam va harakat vaqtini bosqichma-bosqich oshirish.',
      'Har kuni qulay sur''atda qo''shimcha 10–15 daqiqa piyoda yurish va zinadan chiqish.',
      'Mashqdan oldin va keyin toza suv ichish.',
      'Har 60 daqiqa o''tirishdan so''ng 3 daqiqa tik turib yengil cho''zilish.',
      '["Kuniga qo''shimcha 10–15 daqiqa piyoda yurish", "Har soat o''tirishdan keyin 3 daqiqa harakat tanaffusi"]'::jsonb,
      'Gipodinamiya kamayadi va kunlik faollik oshadi.',
      'Bo''g''im yoki yurak muammolarida shifokor tavsiyasiga amal qiling.'),
    (v_id, 'weekly', 'nutrition', 'all', 'all', 1,
      'Ustuvor fokus: Ovqatlanish madaniyati',
      'Muntazam nonushta, suv balansi va meva-sabzavot ulushini oshirish.',
      'Ovqatdan 30 daqiqa o''tgach 10 daqiqa sekin sayr qilish.',
      'Har asosiy taomda sabzavot qo''shish, gazli shirin ichimlik va fastfudni cheklash.',
      'Kechki ovqatni uxlashdan kamida 2–3 soat oldin yakunlash.',
      '["Har kunlik taomnomaga kamida 3 porsiya meva-sabzavot qo''shish", "Shirin gazli ichimlik o''rniga toza suv ichish"]'::jsonb,
      'Metabolizm va kunlik energiya barqarorlashadi.',
      'Surunkali kasalliklarda shaxsiy parhezni shifokor bilan kelishing.'),
    (v_id, 'weekly', 'sleep', 'all', 'all', 1,
      'Ustuvor fokus: Uyqu sifati va rejimi',
      'Yoshga mos uyqu soatini ta''minlash va ekransiz uxlash odatini kiritish.',
      'Ertalabki yorug''likda 15 daqiqa yurish sirkadian ritmni sozlaydi.',
      'Soat 16:00 dan keyin kofein va og''ir yog''li taomlardan saqlanish.',
      'Uxlashdan 45–60 daqiqa oldin barcha ekranlarni o''chirib bir vaqtda yotish.',
      '["Har kecha belgilangan bir vaqtda yotish", "Uxlashdan 45 daqiqa oldin smartfonni qo''yib qo''yish"]'::jsonb,
      'Uyquga ketish osonlashadi va ertalab tetik uyg''onasiz.',
      'Surunkali uyqusizlikda shifokorga murojaat qiling.'),
    (v_id, 'weekly', 'harmful_habits', 'all', 'all', 1,
      'Ustuvor fokus: Zararli odatlardan voz kechish',
      'Tamaki, alkogol va energetik ichimliklar ta''sirini kamaytirish va to''xtatish.',
      'Zararli odat istagi paydo bo''lganda 5 daqiqa tez yurish yoki chuqur nafas olish.',
      'Energetik ichimlik o''rniga limonli suv yoki ko''k choy tanlash.',
      'Tetiklantiruvchi stimulyatorlar o''rniga yetarli tungi uyqu bilan quvvat tiklash.',
      '["Energetik va shirin stimulyatorlardan butunlay tiyilish", "Tamaki/alkogol qo''zg''atuvchilarini sog''lom odat bilan almashtirish"]'::jsonb,
      'Yurak-qon tomir va asab tizimi ortiqcha yuklamadan xalos bo''ladi.',
      'Kuchli qaramlikda mutaxassis shifokor ko''magidan foydalaning.'),
    (v_id, 'weekly', 'mental_wellbeing', 'all', 'all', 1,
      'Ustuvor fokus: Ruhiy holat va kun tartibi',
      'Stressni sog''lom tiklanish usullari bilan boshqarish va ekran gigiyenasini tiklash.',
      'Kuniga 15 daqiqa telefonsiz sokin sayr.',
      'Muntazam ovqatlanish va ortiqcha kofeinni kamaytirish asabiylikni pasaytiradi.',
      'Kuniga 5–10 daqiqa 4-4-6 chuqur nafas mashqi va bo''sh vaqtda ijtimoiy tarmoq limiti.',
      '["Kuniga 5–10 daqiqa chuqur nafas mashqi bajarish", "Bo''sh vaqtda smartfon vaqtiga aniq chegara qo''yish"]'::jsonb,
      'Ruhiy zo''riqish kamayadi va ichki xotirjamlik ortadi.',
      'Uzoq muddatli tushkunlik yoki xavotirda psixolog/shifokorga murojaat qiling.'),
    (v_id, 'weekly', 'motivation', 'all', 'all', 1,
      'Ustuvor fokus: Motivatsiya va profilaktika',
      'Kichik bajarilishi oson maqsadlar orqali ichki ishonch va muntazamlikni oshirish.',
      'O''zingizga yoqadigan eng yengil harakat turidan boshlang (10–15 daqiqa).',
      'Kuniga faqat bitta sog''lom ovqatlanish odatini tanlab 7 kun saqlang.',
      'Har kecha bajarilgan 1 ta foydali ishingizni belgilab o''zingizni rag''batlantiring.',
      '["Har kecha kabinetda bajarilgan vazifalarni belgilash", "Profilaktik tibbiy ko''rik uchun sana rejalashtirish"]'::jsonb,
      'Kichik g''alabalar barqaror motivatsiya yaratadi.',
      'O''zgarishlarni bosqichma-bosqich va xavfsiz sur''atda olib boring.');
END $$;
