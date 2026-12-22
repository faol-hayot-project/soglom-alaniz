import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';

export function PrivacyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6">
        <ButtonLink to="/" variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Bosh sahifaga qaytish
        </ButtonLink>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="green">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Maxfiylik siyosati · v1.0
        </Badge>
        <Badge tone="blue">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Shaxsiy PII yig&apos;ilmaydi
        </Badge>
      </div>

      <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900">
        Maxfiylik va shaxsiy ma&apos;lumotlarni himoya qilish siyosati
      </h1>
      <p className="mt-3 text-base text-slate-600">
        «Sog&apos;lom turmush tarzi» platformasi foydalanuvchilarning maxfiyligini ustuvor tamoyil
        sifatida belgilaydi. Ushbu hujjat qanday ma&apos;lumotlar yig&apos;ilishi, ular qanday
        himoyalanishi va qaysi maqsadlarda qo&apos;llanilishini tushuntiradi.
      </p>

      <div className="mt-8 space-y-6">
        <Card>
          <h2 className="text-lg font-bold text-slate-900">
            1. Qanday ma&apos;lumotlar yig&apos;ilmaydi?
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Platforma respondentning shaxsini bevosita aniqlaydigan ma&apos;lumotlarni —{' '}
            <strong>
              ism, familiya, otasining ismi, telefon raqami, uy manzili, pasport yoki JSHSHIR
            </strong>{' '}
            ma&apos;lumotlarini so&apos;ramaydi va saqlamaydi.
          </p>
        </Card>

        <Card>
          <h2 className="text-lg font-bold text-slate-900">
            2. Qanday ma&apos;lumotlar yig&apos;iladi?
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-600">
            <li>
              <strong>Anonim identifikator:</strong> har bir foydalanuvchiga avtomatik beriladigan
              kod (masalan,{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">STT-2026-XXXXXX</code>).
            </li>
            <li>
              <strong>Demografik ko&apos;rsatkichlar:</strong> yosh, jins (yoki «Aytishni
              xohlamayman»), O&apos;zbekistonning 14 ta hududidan biri va ixtiyoriy tuman/shahar
              nomi.
            </li>
            <li>
              <strong>So&apos;rovnoma javoblari va natijalar:</strong> 20 ta savolga berilgan
              javoblar, hisoblangan STTI indeksi, domen ballari hamda 7/30 kunlik rejada bajarilgan
              vazifalar holati.
            </li>
            <li>
              <strong>Rozilik qaydi:</strong> tadqiqot roziligi berilgan sana va versiyasi; 18
              yoshdan kichiklar uchun qonuniy vakil/ota-ona roziligi tasdig&apos;i (vakilning ismi
              yoki telefoni olinmaydi).
            </li>
          </ul>
        </Card>

        <Card>
          <h2 className="text-lg font-bold text-slate-900">
            3. Ma&apos;lumotlarni izolyatsiya qilish va texnik himoya
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-600">
            <li>
              <strong>Row Level Security (RLS):</strong> ma&apos;lumotlar bazasining barcha
              jadvallarida qat&apos;iy RLS siyosatlari amal qiladi — foydalanuvchi faqat o&apos;z
              sessiyalari va natijalarini ko&apos;radi, boshqa qatnashchilar ma&apos;lumotlariga
              hech qachon kira olmaydi.
            </li>
            <li>
              <strong>Server tomonida tekshiruv:</strong> barcha ma&apos;muriy tahlillar, eksportlar
              va metodika o&apos;zgarishlari server tomonida tekshiriladigan maxsus administrator
              huquqlari orqali bajariladi va audit jurnaliga yoziladi.
            </li>
            <li>
              <strong>Anonimlashtirilgan ilmiy eksport:</strong> tadqiqot eksportlari (CSV, XLSX,
              PDF, SPSS) faqat shaxssizlantirilgan raqamli kodlar va anonim identifikatorlardan
              iborat bo&apos;ladi.
            </li>
          </ul>
        </Card>

        <Card>
          <h2 className="text-lg font-bold text-slate-900">
            4. Voyaga yetmaganlar (18 yoshdan kichiklar) maxfiyligi
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            18 yoshga to&apos;lmagan foydalanuvchilar testda qatnashishi uchun ota-ona yoki qonuniy
            vakilning roziligi talab etiladi. Ushbu rozilik bosqichida ham shaxsiy ism-sharif yoki
            telefon raqami yig&apos;ilmaydi.
          </p>
        </Card>

        <DisclaimerBanner variant="medical" />

        <div className="flex flex-wrap gap-3 pt-2">
          <ButtonLink to="/consent" variant="outline">
            Tadqiqot roziligi shartlarini o&apos;qish
          </ButtonLink>
          <ButtonLink to="/test" variant="primary">
            Testni boshlash
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
