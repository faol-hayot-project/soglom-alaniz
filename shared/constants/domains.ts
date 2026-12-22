export type DomainKey =
  | 'physical_activity'
  | 'nutrition'
  | 'sleep'
  | 'harmful_habits'
  | 'mental_wellbeing'
  | 'motivation';

export interface DomainMeta {
  key: DomainKey;
  order: number;
  nameUz: string;
  shortNameUz: string;
  questionCount: number;
  maxScore: number;
  summaryUz: string;
  accentColor: string;
}

export const LIFESTYLE_DOMAINS: readonly DomainMeta[] = [
  {
    key: 'physical_activity',
    order: 1,
    nameUz: 'Jismoniy faollik',
    shortNameUz: 'Jismoniy faollik',
    questionCount: 5,
    maxScore: 25,
    summaryUz: 'Haftalik mashqlar, kunlik piyoda yurish, o‘tirish vaqti, kuch mashqlari va sport ishtiroki.',
    accentColor: '#16A34A',
  },
  {
    key: 'nutrition',
    order: 2,
    nameUz: 'Ovqatlanish madaniyati',
    shortNameUz: 'Ovqatlanish',
    questionCount: 4,
    maxScore: 20,
    summaryUz: 'Ovqatlanish tartibi, meva-sabzavot iste’moli, kunlik toza suv miqdori va zararli taomlarni cheklash.',
    accentColor: '#059669',
  },
  {
    key: 'sleep',
    order: 3,
    nameUz: 'Uyqu sifati va rejimi',
    shortNameUz: 'Uyqu',
    questionCount: 3,
    maxScore: 15,
    summaryUz: 'Yoshga mos uyqu davomiyligi, ertalabki tetiklik va barqaror uyqu gigiyenasi.',
    accentColor: '#0284C7',
  },
  {
    key: 'harmful_habits',
    order: 4,
    nameUz: 'Zararli odatlar',
    shortNameUz: 'Zararli odatlar',
    questionCount: 3,
    maxScore: 15,
    summaryUz: 'Tamaki/nikotin, spirtli ichimliklar va energetik stimulyatorlardan xolilik darajasi.',
    accentColor: '#1D4ED8',
  },
  {
    key: 'mental_wellbeing',
    order: 5,
    nameUz: 'Ruhiy holat va kun tartibi',
    shortNameUz: 'Ruhiy holat',
    questionCount: 3,
    maxScore: 15,
    summaryUz: 'Stress darajasi, sog‘lom tiklanish usullari, ish-dam olish muvozanati va ekran gigiyenasi.',
    accentColor: '#0D9488',
  },
  {
    key: 'motivation',
    order: 6,
    nameUz: "Sog'lom turmush tarziga motivatsiya",
    shortNameUz: 'Motivatsiya',
    questionCount: 2,
    maxScore: 10,
    summaryUz: 'Sog‘lom odatlarni boshlashga tayyorlik va profilaktik tibbiy madaniyat.',
    accentColor: '#2563EB',
  },
] as const;

export const DOMAIN_BY_KEY = new Map<DomainKey, DomainMeta>(
  LIFESTYLE_DOMAINS.map((d) => [d.key, d]),
);

export const TOTAL_MAX_SCORE = LIFESTYLE_DOMAINS.reduce((acc, d) => acc + d.maxScore, 0);
export const TOTAL_QUESTIONS_V1 = LIFESTYLE_DOMAINS.reduce((acc, d) => acc + d.questionCount, 0);

export const SPSS_MISSING_CODES = {
  SKIPPED: 98,
  PREFER_NOT_TO_ANSWER: 99,
} as const;

export type SttiLevel = 'high' | 'medium' | 'needs_attention' | 'incomplete';

export interface SttiThresholds {
  highMin: number;
  mediumMin: number;
}

export const DEFAULT_STTI_THRESHOLDS: SttiThresholds = {
  highMin: 80,
  mediumMin: 50,
};

export const STTI_LEVEL_LABELS: Record<
  SttiLevel,
  { titleUz: string; descriptionUz: string; tone: 'green' | 'blue' | 'amber' | 'slate' }
> = {
  high: {
    titleUz: 'Yuqori daraja',
    descriptionUz: "Sog'lom turmush tarzi ko'nikmalaringiz yaxshi shakllangan. Mavjud odatlarni mustahkamlash tavsiya etiladi.",
    tone: 'green',
  },
  medium: {
    titleUz: "O'rta daraja",
    descriptionUz: "Asosiy yo'nalishlar qoniqarli, ammo ayrim sohalarda tizimli yaxshilash imkoniyati mavjud.",
    tone: 'blue',
  },
  needs_attention: {
    titleUz: "E'tibor talab daraja",
    descriptionUz: "Bir nechta asosiy yo'nalishlarda bosqichma-bosqich sog'lom odatlarni shakllantirish muhim.",
    tone: 'amber',
  },
  incomplete: {
    titleUz: "Natija to'liq emas",
    descriptionUz: "Aniq indeks hisoblash uchun yetarli savollarga javob berilmadi. Imkon bo'lsa testni to'liqroq to'ldiring.",
    tone: 'slate',
  },
};

export const MEDICAL_DISCLAIMER_UZ =
  "Diqqat! Ushbu test natijasi o'z-o'zini baholash vositasi bo'lib, tibbiy tashxis hisoblanmaydi. Surunkali kasalliklar, jarohatlar yoki sog'lig'ingiz bilan bog'liq shubhalar mavjud bo'lsa, har qanday jismoniy mashq yoki ovqatlanish rejasini boshlashdan oldin shifokor bilan maslahatlashing.";

export const OBSERVATIONAL_CAVEAT_UZ =
  "Ushbu statistik tahlil kuzatuv (observational / cross-sectional) ma'lumotlariga asoslangan bo'lib, sabab-oqibat (causal) bog'liqligini isbotlamaydi.";

export const PLATFORM_SLOGAN_UZ = "Sog'lom turmush tarzi — sog'lom kelajak sari qadam!";
