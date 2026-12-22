import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { HeartPulse, Lock, Menu, ShieldCheck, X } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { PLATFORM_SLOGAN_UZ } from '@shared/constants/domains';

const NAV_LINKS = [
  { to: '/', label: 'Bosh sahifa', end: true },
  { to: '/#foydali-malumotlar', label: "Foydali ma'lumotlar", isHash: true },
  { to: '/cabinet', label: 'Shaxsiy kabinet' },
  { to: '/privacy', label: 'Maxfiylik' },
  { to: '/consent', label: 'Tadqiqot roziligi' },
];

export function PublicLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-blue-600 text-white shadow-sm">
              <HeartPulse className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-slate-900">
                Sog&apos;lom turmush tarzi
              </span>
              <span className="hidden text-xs font-medium text-emerald-700 sm:block">
                O&apos;zbekiston diagnostika platformasi
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Asosiy navigatsiya">
            {NAV_LINKS.map((item) =>
              item.isHash ? (
                <a
                  key={item.to}
                  href={item.to}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  {item.label}
                </a>
              ) : (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ),
            )}
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <ButtonLink to="/admin/login" variant="outline" size="sm">
              <Lock className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              Admin
            </ButtonLink>
            <ButtonLink to="/test" variant="primary" size="sm">
              Testni boshlash
            </ButtonLink>
          </div>

          <button
            type="button"
            className="inline-flex items-center justify-center rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Menyuni yopish' : 'Menyuni ochish'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        {mobileMenuOpen ? (
          <div className="border-t border-slate-200 bg-white px-4 pb-5 pt-3 md:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobil navigatsiya">
              {NAV_LINKS.map((item) =>
                item.isHash ? (
                  <a
                    key={item.to}
                    href={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {item.label}
                  </a>
                ) : (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `rounded-lg px-3 py-2.5 text-sm font-medium ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ),
              )}
              <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3">
                <ButtonLink
                  to="/test"
                  variant="primary"
                  size="md"
                  className="w-full"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Testni boshlash
                </ButtonLink>
                <ButtonLink
                  to="/admin/login"
                  variant="outline"
                  size="md"
                  className="w-full"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Lock className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  Admin panel
                </ButtonLink>
              </div>
            </nav>
          </div>
        ) : null}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-3">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-600 to-blue-600 text-white">
                  <HeartPulse className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-base font-bold text-slate-900">Sog&apos;lom turmush tarzi</span>
              </div>
              <p className="mt-3 text-sm font-medium text-emerald-800">
                «{PLATFORM_SLOGAN_UZ}»
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                O&apos;zbekiston aholisi uchun ilmiy-amaliy o&apos;z-o&apos;zini baholash,
                shaxsiylashtirilgan tavsiyalar va anonim sog&apos;lomlik monitoringi platformasi.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900">Bo&apos;limlar</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li>
                  <Link to="/test" className="hover:text-emerald-700">
                    Testni boshlash
                  </Link>
                </li>
                <li>
                  <Link to="/cabinet" className="hover:text-emerald-700">
                    Shaxsiy kabinet
                  </Link>
                </li>
                <li>
                  <Link to="/privacy" className="hover:text-emerald-700">
                    Maxfiylik siyosati
                  </Link>
                </li>
                <li>
                  <Link to="/consent" className="hover:text-emerald-700">
                    Ilmiy tadqiqot roziligi
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900">Anonimlik va xavfsizlik</h3>
              <div className="mt-3 flex items-start gap-2.5 text-xs leading-relaxed text-slate-600">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <p>
                  Platforma ism, familiya yoki telefon raqami so&apos;ramaydi. Barcha javoblar
                  anonim kod bilan saqlanadi va faqat shaxsiy tahlil hamda umumlashtirilgan ilmiy
                  statistika uchun qo&apos;llaniladi.
                </p>
              </div>
              <div className="mt-4">
                <Link
                  to="/admin/login"
                  className="text-xs font-medium text-slate-500 underline decoration-slate-300 underline-offset-4 hover:text-blue-700"
                >
                  Administrator va tadqiqotchilar uchun kirish
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-8 border-t border-slate-100 pt-6 text-xs text-slate-500 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} «Sog&apos;lom turmush tarzi» platformasi. O&apos;zbekiston.</p>
            <p>Ushbu platforma tibbiy tashxis vositasi emas — faqat o&apos;z-o&apos;zini baholash va ma&apos;rifiy maqsadlar uchun.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
