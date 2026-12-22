import {
  Activity,
  Apple,
  ArrowRight,
  Ban,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  Moon,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import {
  LIFESTYLE_DOMAINS,
  PLATFORM_SLOGAN_UZ,
  TOTAL_MAX_SCORE,
  TOTAL_QUESTIONS_V1,
} from '@shared/constants/domains';

const HEALTH_GUIDES = [
  {
    key: 'physical_activity',
    icon: Activity,
    title: 'Jismoniy faollik',
    badge: 'Haftasiga 150+ daqiqa',
    color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    points: [
      "JSST tavsiyasiga ko'ra kattalar haftasiga kamida 150 daqiqa o'rtacha intensivlikdagi aerob mashqlar (tez yurish, suzish, velosiped) bajarishi lozim.",
      "Har kuni 30–60 daqiqa piyoda yurish yurak-qon tomir tizimi faoliyatini yaxshilaydi va metabolizmni faollashtiradi.",
      "Uzoq o'tirib ishlaganda har 45–60 daqiqada 3–5 daqiqa turib yengil cho'zilish mashqlarini bajarish gipodinamiya xavfini kamaytiradi.",
    ],
  },
  {
    key: 'nutrition',
    icon: Apple,
    title: 'Ovqatlanish madaniyati',
    badge: 'Kuniga 400 g meva-sabzavot',
    color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    points: [
      "Kunlik taomnomada 4–5 porsiya (kamida 400 g) yangi meva, sabzavot va ko'katlar bo'lishi vitamin va kletchatka ehtiyojini qoplaydi.",
      "Nonushtani o'tkazib yubormaslik va kechki ovqatni uxlashdan kamida 2–3 soat oldin iste'mol qilish qon shakarini barqaror saqlaydi.",
      "Kuniga 1,5–2 litr toza ichimlik suvi ichish, shirin gazli ichimliklar, ortiqcha tuz va fastfudni cheklash muhim.",
    ],
  },
  {
    key: 'sleep',
    icon: Moon,
    title: 'Uyqu sifati va rejimi',
    badge: 'Yoshga mos 7–9 soat',
    color: 'text-blue-700 bg-blue-50 border-blue-200',
    points: [
      "Uyqu me'yori yoshga bog'liq: o'smirlar (15–18 yosh) uchun 8–10 soat, kattalar (19–60 yosh) uchun 7–9 soat, 60+ yoshdagilar uchun 7–8 soat maqbul.",
      "Har kuni deyarli bir vaqtda yotish va uyg'onish sirkadian ritmni barqarorlashtiradi va ertalabki tetiklikni oshiradi.",
      "Uxlashdan 45–60 daqiqa oldin smartfon va yorqin ekranlardan voz kechish melatonin ishlab chiqarilishini qo'llab-quvvatlaydi.",
    ],
  },
  {
    key: 'harmful_habits',
    icon: Ban,
    title: 'Zararli odatlardan xolilik',
    badge: 'Profilaktika asosi',
    color: 'text-blue-700 bg-blue-50 border-blue-200',
    points: [
      "Tamaki, veyp, nosvoy va chilimdan butunlay voz kechish o'pka va yurak-qon tomir kasalliklari xavfini keskin pasaytiradi.",
      "Alkogolning mutlaqo xavfsiz dozasi mavjud emas — undan voz kechish jigar, uyqu sifati va ruhiy barqarorlikka ijobiy ta'sir ko'rsatadi.",
      "Energetik ichimliklar va ortiqcha kofein yurak urishini tezlashtirib, uyqu buzilishi va charchoqni kuchaytiradi.",
    ],
  },
  {
    key: 'mental_wellbeing',
    icon: Brain,
    title: 'Ruhiy holat va kun tartibi',
    badge: 'Stressni boshqarish',
    color: 'text-teal-700 bg-teal-50 border-teal-200',
    points: [
      "Surunkali stress immunitet, uyqu va ovqatlanish odatlariga bevosita salbiy ta'sir ko'rsatadi.",
      "Kuniga 10–15 daqiqa sokin nafas mashqlari, ochiq havoda sayr qilish va yaqinlar bilan jonli muloqot ruhiy tiklanishni tezlashtiradi.",
      "Ish/o'qish va dam olish chegarasini belgilash hamda ijtimoiy tarmoqlardagi ortiqcha ekran vaqtini qisqartirish diqqatni tiklaydi.",
    ],
  },
  {
    key: 'motivation',
    icon: Sparkles,
    title: 'Barqaror odatlar va motivatsiya',
    badge: 'Kichik qadamlar kuchi',
    color: 'text-blue-700 bg-blue-50 border-blue-200',
    points: [
      "Katta o'zgarishlar birdaniga emas, kunlik 10–15 daqiqalik kichik va bajarilishi oson qadamlardan boshlanadi.",
      "7 kunlik qisqa reja dastlabki ritmni yo'lga qo'yadi, 30 kunlik tizimli dastur esa yangi odatni mustahkamlaydi.",
      "Yilda kamida 1 marta profilaktik tibbiy ko'rikdan o'tish ko'plab kasalliklarni erta bosqichda oldini olishga yordam beradi.",
    ],
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    icon: Lock,
    title: 'Anonim demografiya',
    description:
      "Ism va telefon raqamisiz faqat yosh, jins, hudud va ilmiy rozilik kiritiladi. Sizga maxsus anonim kod beriladi.",
  },
  {
    step: '02',
    icon: ClipboardCheck,
    title: '20 ta savol (3–5 daqiqa)',
    description:
      "Har bir savol alohida ko'rsatiladi, javoblar avtomatik saqlanadi. Xohlagan savolga «Javob berishni xohlamayman» tanlash mumkin.",
  },
  {
    step: '03',
    icon: TrendingUp,
    title: 'STTI 0–100 tahlili',
    description:
      "Serverda 6 yo'nalish bo'yicha aniq ballar, umumiy indeks, daraja va e'tibor talab qiluvchi 3 ta ustuvor yo'nalish hisoblanadi.",
  },
  {
    step: '04',
    icon: Target,
    title: '7 va 30 kunlik reja',
    description:
      "Yoshingiz va jismoniy holatingizga mos xavfsiz tavsiyalar, kunlik vazifalar va progressni belgilash imkoniyati taqdim etiladi.",
  },
];

export function HomePage() {
  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-br from-emerald-50 via-white to-blue-50">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <Badge tone="green" className="mb-5">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                O&apos;zbekiston aholisi uchun 100% anonim sog&apos;lomlik diagnostikasi
              </Badge>

              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl lg:leading-[1.12]">
                «{PLATFORM_SLOGAN_UZ}»
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Jismoniy faollik, ovqatlanish, uyqu, zararli odatlar, ruhiy holat va motivatsiya
                bo&apos;yicha 20 ta savolga javob bering — <strong>Sog&apos;lom turmush tarzi
                indeksidagi (STTI)</strong> natijangizni, shaxsiy tavsiyalarni hamda 7 va 30
                kunlik amaliy rejangizni darhol oling.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <ButtonLink to="/test" variant="primary" size="lg">
                  Testni boshlash
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </ButtonLink>
                <a
                  href="#foydali-malumotlar"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-6 py-3.5 text-base font-semibold text-blue-700 transition-colors hover:bg-blue-50"
                >
                  Foydali ma&apos;lumotlar
                </a>
              </div>

              <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200/80 bg-white/90 px-3.5 py-3">
                  <dt className="text-xs font-medium text-slate-500">Savollar soni</dt>
                  <dd className="mt-0.5 text-lg font-bold text-slate-900">{TOTAL_QUESTIONS_V1} ta</dd>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white/90 px-3.5 py-3">
                  <dt className="text-xs font-medium text-slate-500">Maksimal indeks</dt>
                  <dd className="mt-0.5 text-lg font-bold text-emerald-700">{TOTAL_MAX_SCORE} ball</dd>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white/90 px-3.5 py-3">
                  <dt className="text-xs font-medium text-slate-500">O&apos;rtacha vaqt</dt>
                  <dd className="mt-0.5 flex items-center gap-1 text-lg font-bold text-blue-700">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    3–5 daq
                  </dd>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white/90 px-3.5 py-3">
                  <dt className="text-xs font-medium text-slate-500">Shaxsiy ma&apos;lumot</dt>
                  <dd className="mt-0.5 text-lg font-bold text-emerald-700">Ism yo&apos;q</dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-5">
              <Card className="border-emerald-200/70 bg-white/95 shadow-lg shadow-emerald-950/5">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                      Baholash tuzilmasi (v1.0)
                    </p>
                    <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                      6 ta yo&apos;nalish · {TOTAL_MAX_SCORE} ballik STTI
                    </h2>
                  </div>
                  <Badge tone="blue">14 hudud</Badge>
                </div>

                <ul className="mt-4 space-y-3">
                  {LIFESTYLE_DOMAINS.map((domain) => (
                    <li key={domain.key} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-800">{domain.nameUz}</span>
                        <span className="text-xs font-semibold text-slate-600">
                          {domain.questionCount} savol · {domain.maxScore} ball
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${(domain.maxScore / TOTAL_MAX_SCORE) * 100 * 3.2}%`,
                            maxWidth: '100%',
                            backgroundColor: domain.accentColor,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
                  <div className="rounded-lg bg-emerald-50 px-2 py-2 text-emerald-800">
                    <div className="font-bold">80–100</div>
                    <div className="mt-0.5 font-medium">Yuqori</div>
                  </div>
                  <div className="rounded-lg bg-blue-50 px-2 py-2 text-blue-800">
                    <div className="font-bold">50–79</div>
                    <div className="mt-0.5 font-medium">O&apos;rta</div>
                  </div>
                  <div className="rounded-lg bg-amber-50 px-2 py-2 text-amber-900">
                    <div className="font-bold">0–49</div>
                    <div className="mt-0.5 font-medium">E&apos;tibor talab</div>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Loyiha haqida */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <Badge tone="blue">Loyiha haqida</Badge>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Ilmiy yondashuv va amaliy foyda bir platformada
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              «Sog&apos;lom turmush tarzi» platformasi O&apos;zbekistonning barcha 14 ta hududi
              (Qoraqalpog&apos;iston Respublikasi, 12 ta viloyat va Toshkent shahri) aholisiga o&apos;z
              kundalik odatlarini xolis baholash hamda sog&apos;lom odatlarni tizimli shakllantirish
              uchun yaratilgan.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            <Card>
              <h3 className="text-base font-bold text-slate-900">To&apos;liq anonimlik kafolati</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Sizdan ism, familiya yoki telefon raqami so&apos;ralmaydi. Har bir qatnashchiga
                noyob anonim identifikator beriladi va natijangizni faqat o&apos;zingiz ko&apos;rasiz.
              </p>
            </Card>
            <Card>
              <h3 className="text-base font-bold text-slate-900">Yoshga mos adolatli baholash</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Uyqu davomiyligi yosh guruhi me&apos;yorlari asosida baholanadi; o&apos;tkazib
                yuborilgan yoki «Javob berishni xohlamayman» savollari hech qachon 0 ball qilinmaydi.
              </p>
            </Card>
            <Card>
              <h3 className="text-base font-bold text-slate-900">Amaliy 7 va 30 kunlik rejalar</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Natijangizdagi eng past 3 ta yo&apos;nalishga ustuvorlik berilib, yoshingiz va
                faollik darajangizga mos xavfsiz kunlik vazifalar tuziladi.
              </p>
            </Card>
            <Card>
              <h3 className="text-base font-bold text-slate-900">Ochiq metodologik mas&apos;uliyat</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Platforma shifokor tashxisi o&apos;rnini bosmaydi; u profilaktik madaniyatni oshirish
                va aholining sog&apos;lomlik ko&apos;rsatkichlarini anonim ilmiy tahlil qilishga
                xizmat qiladi.
              </p>
            </Card>
          </div>
        </div>

        <DisclaimerBanner className="mt-8" />
      </section>

      {/* Qanday ishlaydi */}
      <section className="border-y border-slate-200/80 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <Badge tone="green">4 oddiy qadam</Badge>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Diagnostika qanday ishlaydi?
            </h2>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="relative rounded-2xl border border-slate-200 bg-slate-50/60 p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="text-2xl font-extrabold text-slate-200">{item.step}</span>
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Foydali sog'lomlik ma'lumotlari */}
      <section id="foydali-malumotlar" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <Badge tone="blue">Ma&apos;rifiy bo&apos;lim</Badge>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Sog&apos;lom turmush tarzi bo&apos;yicha foydali ma&apos;lumotlar
          </h2>
          <p className="mt-2 text-base text-slate-600">
            Har bir yo&apos;nalish bo&apos;yicha xalqaro profilaktik tavsiyalarga tayangan qisqa va
            amaliy eslatmalar:
          </p>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {HEALTH_GUIDES.map((guide) => {
            const Icon = guide.icon;
            return (
              <Card key={guide.key} className="flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${guide.color}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                    {guide.badge}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">{guide.title}</h3>
                <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-600">
                  {guide.points.map((point) => (
                    <li key={point} className="flex items-start gap-2">
                      <CheckCircle2
                        className="mt-1 h-4 w-4 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-700 via-emerald-600 to-blue-700 px-6 py-10 text-white shadow-lg sm:px-12 sm:py-12">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                Bugun o&apos;z sog&apos;lom turmush tarzi indeksingizni aniqlang
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-emerald-50 sm:text-base">
                Test bepul va to&apos;liq anonim. Yakunida shaxsiy kabinetingizda grafik tahlil,
                ustuvor tavsiyalar hamda 7 va 30 kunlik amaliy reja ochiladi.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <ButtonLink
                to="/test"
                variant="outline"
                size="lg"
                className="border-white bg-white text-emerald-800 hover:bg-emerald-50"
              >
                Testni boshlash
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
