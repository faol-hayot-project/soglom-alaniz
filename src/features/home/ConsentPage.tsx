import { ArrowLeft, CheckCircle2, FileCheck2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { OBSERVATIONAL_CAVEAT_UZ } from '@shared/constants/domains';

export function ConsentPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6">
        <ButtonLink to="/" variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Bosh sahifaga qaytish
        </ButtonLink>
      </div>

      <Badge tone="blue">
        <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
        Ilmiy tadqiqot roziligi · v1.0
      </Badge>

      <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900">
        Ilmiy-statistik tadqiqotda ishtirok etish uchun xabardor rozilik
      </h1>
      <p className="mt-3 text-base text-slate-600">
        Testni boshlashdan oldin quyidagi shartlar bilan tanishib chiqing. Ishtirok etish to&apos;liq
        ixtiyoriy va bepul.
      </p>

      <div className="mt-8 space-y-6">
        <Card>
          <h2 className="text-lg font-bold text-slate-900">1. Tadqiqot maqsadi</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Ushbu so&apos;rovnoma O&apos;zbekiston aholisining 14 ta hududi, yosh guruhlari va
            jinslar kesimida sog&apos;lom turmush tarzi ko&apos;rsatkichlarini (jismoniy faollik,
            ovqatlanish, uyqu, zararli odatlar, ruhiy holat va motivatsiya) o&apos;rganish hamda
            sog&apos;lomlikni targ&apos;ib qilish bo&apos;yicha ilmiy asoslangan tavsiyalar ishlab
            chiqishga qaratilgan.
          </p>
        </Card>

        <Card>
          <h2 className="text-lg font-bold text-slate-900">2. Ishtirokchining huquqlari</h2>
          <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-600">
            {[
              "Ishtirok etish mutlaqo ixtiyoriy — siz istalgan bosqichda testni to'xtatishingiz mumkin.",
              "Har bir savolda, ayniqsa sezgir savollarda (zararli odatlar, stress), «Javob berishni xohlamayman» variantini tanlash yoki savolni o'tkazib yuborish huquqingiz bor.",
              "O'tkazib yuborilgan yoki javob berilmagan savollar sizga salbiy 0 ball sifatida yozilmaydi — natija faqat javob berilgan savollar asosida qayta normallanadi.",
              "Test yakunida siz faqat o'zingizga tegishli natija, grafiklar, tavsiyalar va 7/30 kunlik amaliy rejani ko'rasiz.",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <h2 className="text-lg font-bold text-slate-900">
            3. Voyaga yetmagan ishtirokchilar (18 yoshdan kichiklar)
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Agar ishtirokchi 18 yoshga to&apos;lmagan bo&apos;lsa, qonunchilik va tadqiqot etikasi
            talablariga muvofiq ota-ona yoki qonuniy vakil ushbu shartlar bilan tanishib, testda
            ishtirok etishga alohida tasdiq berishi talab qilinadi.
          </p>
        </Card>

        <Card>
          <h2 className="text-lg font-bold text-slate-900">4. Ilmiy va tibbiy cheklovlar</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{OBSERVATIONAL_CAVEAT_UZ}</p>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            So&apos;rovnoma mualliflik metodikasi qoralamasi bo&apos;lib, tibbiy tashxis qo&apos;ymaydi.
          </p>
        </Card>

        <DisclaimerBanner variant="medical" />

        <div className="flex flex-wrap gap-3 pt-2">
          <ButtonLink to="/privacy" variant="outline">
            Maxfiylik siyosati
          </ButtonLink>
          <ButtonLink to="/test" variant="primary">
            Roziman — Testni boshlash
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
