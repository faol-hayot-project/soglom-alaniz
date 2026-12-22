import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { PublicLayout } from '@/app/layouts/PublicLayout';
import { HomePage } from '@/features/home/HomePage';
import { PrivacyPage } from '@/features/home/PrivacyPage';
import { ConsentPage } from '@/features/home/ConsentPage';
import { TestPage } from '@/features/test/TestPage';
import { Spinner } from '@/components/ui/Spinner';

const CabinetPage = lazy(() =>
  import('@/features/cabinet/CabinetPage').then((m) => ({ default: m.CabinetPage })),
);
const AdminGuard = lazy(() =>
  import('@/features/admin/AdminGuard').then((m) => ({ default: m.AdminGuard })),
);
const AdminLoginPage = lazy(() =>
  import('@/features/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage })),
);
const AdminLayout = lazy(() =>
  import('@/features/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })),
);
const AdminOverviewPage = lazy(() =>
  import('@/features/admin/AdminOverviewPage').then((m) => ({ default: m.AdminOverviewPage })),
);
const AdminRegionsPage = lazy(() =>
  import('@/features/admin/AdminRegionsPage').then((m) => ({ default: m.AdminRegionsPage })),
);
const AdminMethodologyPage = lazy(() =>
  import('@/features/admin/AdminMethodologyPage').then((m) => ({ default: m.AdminMethodologyPage })),
);
const AdminSecurityPage = lazy(() =>
  import('@/features/admin/AdminSecurityPage').then((m) => ({ default: m.AdminSecurityPage })),
);
const AdminSciencePage = lazy(() =>
  import('@/features/science/AdminSciencePage').then((m) => ({ default: m.AdminSciencePage })),
);
const AdminReportsPage = lazy(() =>
  import('@/features/reports/AdminReportsPage').then((m) => ({ default: m.AdminReportsPage })),
);

function LazyWrap({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <Spinner label="Sahifa yuklanmoqda..." />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/privacy', element: <PrivacyPage /> },
      { path: '/consent', element: <ConsentPage /> },
      { path: '/test', element: <TestPage /> },
      {
        path: '/cabinet',
        element: (
          <LazyWrap>
            <CabinetPage />
          </LazyWrap>
        ),
      },
    ],
  },
  {
    path: '/admin/login',
    element: (
      <LazyWrap>
        <AdminLoginPage />
      </LazyWrap>
    ),
  },
  {
    path: '/admin',
    element: (
      <LazyWrap>
        <AdminGuard>
          <AdminLayout />
        </AdminGuard>
      </LazyWrap>
    ),
    children: [
      { index: true, element: <AdminOverviewPage /> },
      { path: 'regions', element: <AdminRegionsPage /> },
      { path: 'methodology', element: <AdminMethodologyPage /> },
      { path: 'science', element: <AdminSciencePage /> },
      { path: 'reports', element: <AdminReportsPage /> },
      { path: 'security', element: <AdminSecurityPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
