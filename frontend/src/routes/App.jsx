import { Routes, Route, Link } from 'react-router-dom';
import { lazy, Suspense } from 'react';
const AuthPage = lazy(() =>
  import('../pages/Auth.jsx').then((m) => ({ default: m.AuthPage })),
);
import { Shell, WriteOnly, Overview, Account } from '../pages/Shell.jsx';
import { AdminOnly } from '../pages/Shell.jsx';
const Dashboard = lazy(() => import('../pages/Dashboard.jsx'));
const Reports = lazy(() => import('../pages/Reports.jsx'));
const Administration = lazy(() => import('../pages/Administration.jsx'));
const Catalog = lazy(() =>
  import('../pages/Catalog.jsx').then((m) => ({ default: m.Catalog })),
);
const ProductDetail = lazy(() =>
  import('../pages/Catalog.jsx').then((m) => ({ default: m.ProductDetail })),
);
const Movements = lazy(() =>
  import('../pages/Movements.jsx').then((m) => ({ default: m.Movements })),
);
const MovementDetail = lazy(() =>
  import('../pages/Movements.jsx').then((m) => ({ default: m.MovementDetail })),
);
const StockPage = lazy(() =>
  import('../pages/Movements.jsx').then((m) => ({ default: m.StockPage })),
);
import { Toasts, PageHead, Loading } from '../components/common.jsx';
export function App() {
  return (
    <>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/login" element={<AuthPage key="login" />} />
          <Route
            path="/register"
            element={<AuthPage key="register" registering />}
          />
          <Route element={<Shell />}>
            <Route index element={<Overview />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/reports" element={<Reports />} />
            {['users', 'audit-logs'].flatMap((kind) =>
              ['', '/:id'].map((suffix) => (
                <Route
                  key={kind + suffix}
                  path={'/' + kind + suffix}
                  element={
                    <AdminOnly>
                      <Administration
                        key={kind + suffix}
                        users={kind === 'users'}
                      />
                    </AdminOnly>
                  }
                />
              )),
            )}
            {['products', 'categories', 'suppliers'].map((kind) => (
              <Route
                path={'/' + kind}
                key={kind}
                element={<Catalog key={kind} kind={kind} />}
              />
            ))}
            <Route path="/products/:id" element={<ProductDetail />} />
            <Route path="/movements" element={<Movements />} />
            <Route path="/movements/:id" element={<MovementDetail />} />
            {['in', 'out', 'adjust'].map((type) => (
              <Route
                key={type}
                path={'/stock/' + type}
                element={
                  <WriteOnly>
                    <StockPage key={type} type={type} />
                  </WriteOnly>
                }
              />
            ))}
            <Route path="/account" element={<Account />} />
            <Route
              path="*"
              element={
                <>
                  <PageHead title="Page not found" />
                  <Link to="/">Back to overview</Link>
                </>
              }
            />
          </Route>
        </Routes>
      </Suspense>
      <Toasts />
    </>
  );
}
