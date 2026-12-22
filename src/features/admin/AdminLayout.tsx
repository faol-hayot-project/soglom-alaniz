import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  FileSpreadsheet,
  FlaskConical,
  HeartPulse,
  LogOut,
  Map as MapIcon,
  Menu,
  Settings2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { useAuth } from '@/features/auth/AuthProvider';
import { useAdminStatus } from '@/features/admin/AdminGuard';
import { logoutAdminSession } from '@/features/admin/adminApi';

const ADMIN_NAV = [
  { to: '/admin', label: 'Umumiy tahlil va filtrlar', icon: BarChart3, end: true },
  { to: '/admin/regions', label: '14 hudud va Xarita', icon: MapIcon },
  { to: '/admin/methodology', label: 'Metodika va tavsiyalar', icon: Settings2 },
  { to: '/admin/science', label: 'Ilmiy tahlil va eksport', icon: FlaskConical },
  { to: '/admin/reports', label: 'Avtomatik hisobotlar', icon: FileSpreadsheet },
  { to: '/admin/security', label: 'MFA va Audit jurnali', icon: ShieldCheck },
];

export function AdminLayout() {
  const { signOut } = useAuth();
  const admin = useAdminStatus();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  async function handleLogout() {
    try {
      await logoutAdminSession();
    } catch {
      // Continue client sign-out even if RPC fails
    }
    await signOut();
    navigate('/admin/login', { replace: true });
  }

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden w-68 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-blue-600 text-white">
            <HeartPulse className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-extrabold text-slate-900">STTI Admin Panel</p>
            <p className="truncate text-[11px] font-medium text-blue-700">{admin.display_label}</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Admin navigatsiya">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-800'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Rol:</span>
            <Badge tone="blue">{admin.role}</Badge>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Link to="/" className="text-xs font-medium text-slate-600 hover:text-emerald-700">
              Ommaviy sayt
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Chiqish
            </button>
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen((p) => !p)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Admin menyu"
            >
              {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <span className="text-sm font-bold text-slate-900">STTI Admin Panel</span>
          </div>
          <Badge tone="blue">{admin.role}</Badge>
        </header>

        {drawerOpen ? (
          <div className="border-b border-slate-200 bg-white p-3 lg:hidden">
            <nav className="space-y-1">
              {ADMIN_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setDrawerOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold ${
                        isActive ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-100'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="mt-2 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" />
                Chiqish
              </button>
            </nav>
          </div>
        ) : null}

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
