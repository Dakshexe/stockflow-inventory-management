import { useEffect, useState } from 'react';
import {
  Link,
  NavLink,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  LayoutDashboard,
  ChartColumn,
  Files,
  Users,
  ScrollText,
  Boxes,
  Tags,
  Truck,
  ArrowLeftRight,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  Sun,
  Moon,
  ChevronDown,
  ChevronRight,
  LogOut,
  Settings2,
  Box,
  ArrowUpRight,
  PackagePlus,
  PackageMinus,
  ClipboardCheck,
  Layers3,
} from 'lucide-react';
import { useAuth } from '../context/session.jsx';
import {
  Brand,
  Loading,
  PageHead,
  Modal,
  Badge,
  Warehouse,
  notify,
} from '../components/common.jsx';
import { Button } from '../components/ui/button.jsx';
const links = [
  ['/', 'Overview', LayoutDashboard],
  ['/products', 'Products', Boxes],
  ['/categories', 'Categories', Tags],
  ['/suppliers', 'Suppliers', Truck],
  ['/movements', 'Movement history', ArrowLeftRight],
  ['/dashboard', 'Dashboard', ChartColumn],
  ['/reports', 'Reports', Files],
];
function directoryLinks(user) {
  return user.role === 'ADMIN'
    ? [
        ...links,
        ['/audit-logs', 'Audit logs', ScrollText],
        ['/users', 'User management', Users],
      ]
    : links;
}
export function themeToggle() {
  const value =
    document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('stockflow.theme', value);
  document.documentElement.dataset.theme = value;
  window.dispatchEvent(new Event('theme-change'));
}
export function Shell() {
  const { user, loading, logout } = useAuth();
  const [small, collapse] = useState(false),
    [mobile, drawer] = useState(false),
    [dark, setDark] = useState(
      document.documentElement.dataset.theme === 'dark',
    );
  const loc = useLocation();
  useEffect(() => {
    drawer(false);
  }, [loc.pathname]);
  useEffect(() => {
    const fn = () => setDark(document.documentElement.dataset.theme === 'dark');
    window.addEventListener('theme-change', fn);
    return () => window.removeEventListener('theme-change', fn);
  }, []);
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  const nav = (
    <nav aria-label="Main navigation">
      {directoryLinks(user).map(([path, title, Icon], i) => (
        <div key={path}>
          {i === 1 && <div className="nav-label">INVENTORY</div>}
          {i === 4 && <div className="nav-label">OPERATIONS</div>}
          <NavLink title={title} end={path === '/'} to={path}>
            <Icon size={19} />
            <span>{title}</span>
          </NavLink>
        </div>
      ))}
      {user.role !== 'VIEWER' &&
        [
          ['in', 'Stock IN', PackagePlus],
          ['out', 'Stock OUT', PackageMinus],
          ['adjust', 'Stock adjustment', ClipboardCheck],
        ].map(([path, label, Icon]) => (
          <NavLink key={path} to={'/stock/' + path} title={label}>
            <Icon size={19} />
            <span>{label}</span>
          </NavLink>
        ))}
    </nav>
  );
  const crumbs = loc.pathname
    .split('/')
    .filter(Boolean)
    .map((s) =>
      s.length > 30
        ? 'Details'
        : s === 'in'
          ? 'Receive'
          : s === 'out'
            ? 'Issue'
            : s,
    );
  return (
    <div className={'shell ' + (small ? 'collapsed' : '')}>
      <aside className="sidebar">
        <Link to="/" aria-label="StockFlow overview">
          <Brand />
        </Link>
        <div className="nav-label">WORKSPACE</div>
        {nav}
        <div className="side-base">
          <NavLink to="/account">
            <Settings2 size={18} />
            <span>Account settings</span>
          </NavLink>
          <button
            onClick={() => collapse(!small)}
            aria-label={small ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {small ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            <span>{small ? 'Expand sidebar' : 'Collapse sidebar'}</span>
          </button>
        </div>
      </aside>
      {mobile && (
        <Modal title="Workspace navigation" close={() => drawer(false)}>
          {nav}
        </Modal>
      )}
      <div className="workspace">
        <header>
          <button
            className="icon mobile-menu"
            aria-label="Open navigation"
            onClick={() => drawer(true)}
          >
            <Menu />
          </button>
          <div className="crumb">
            <Layers3 size={16} />
            <Link to="/">Workspace</Link>
            {(crumbs.length ? crumbs : ['Overview']).map((s, i) => (
              <span key={i}>
                <ChevronRight size={13} />
                {s}
              </span>
            ))}
          </div>
          <button
            className="icon"
            onClick={themeToggle}
            aria-label="Toggle theme"
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <details className="profile">
            <summary>
              <span className="avatar">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
              <span>
                {user.name}
                <small>{user.role.toLowerCase()}</small>
              </span>
              <ChevronDown size={14} />
            </summary>
            <div>
              <Link to="/account">Account settings</Link>
              <button
                onClick={() =>
                  logout().catch(() =>
                    notify(
                      'Signed out locally. Server logout could not be confirmed.',
                    ),
                  )
                }
              >
                <LogOut size={15} /> Sign out
              </button>
            </div>
          </details>
        </header>
        <main className="main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
export function WriteOnly({ children }) {
  return useAuth().canWrite ? (
    children
  ) : (
    <PageHead
      section="Workspace"
      title="Access restricted"
      description="Your viewer account has read-only access."
    />
  );
}
export function Overview() {
  const { user, canWrite } = useAuth();
  const nav = useNavigate(),
    [search, setSearch] = useState('');
  return (
    <>
      <PageHead
        section="WORKSPACE"
        title="Overview"
        description={'Welcome back, ' + user.name + '.'}
      />
      <section className="hero">
        <div>
          <span className="kicker">
            <Box size={15} /> INVENTORY WORKSPACE
          </span>
          <h2>Find a product</h2>
          <form
            className="hero-search"
            onSubmit={(e) => {
              e.preventDefault();
              nav(
                search.trim()
                  ? '/products?' + new URLSearchParams({ q: search.trim() })
                  : '/products',
              );
            }}
          >
            <input
              aria-label="Product name or SKU"
              maxLength={160}
              placeholder="Product name or SKU"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button>
              Search catalog <ArrowUpRight size={15} />
            </Button>
          </form>
        </div>
        <Warehouse />
      </section>
      <h2 className="subhead">Workspace directory</h2>
      <div className="dir-grid">
        {directoryLinks(user)
          .slice(1)
          .map(([path, title, Icon], i) => (
            <Link className={'dir card tone-' + i} key={path} to={path}>
              <span className="symbol">
                <Icon />
              </span>
              <span>
                <strong>{title}</strong>
                <small>
                  {
                    [
                      'Browse SKUs, pricing and balances',
                      'Organize the product catalog',
                      'Find contacts and supply partners',
                      'Trace receipts, issues and counts',
                      'Inspect stock levels and movement trends',
                      'Review and export filtered records',
                      'Inspect recorded account and inventory events',
                      'Manage roles and account access',
                    ][i]
                  }
                </small>
              </span>
              <ChevronRight size={16} />
            </Link>
          ))}
      </div>
      {canWrite && (
        <>
          <h2 className="subhead">Stock operations</h2>
          <div className="operation-grid">
            {[
              ['in', 'Receive stock', PackagePlus],
              ['out', 'Issue stock', PackageMinus],
              ['adjust', 'Adjust stock', ClipboardCheck],
            ].map(([k, label, Icon]) => (
              <Link key={k} className="card op" to={'/stock/' + k}>
                <Icon size={18} />
                {label}
                <ArrowUpRight size={15} />
              </Link>
            ))}
          </div>
        </>
      )}
    </>
  );
}
export function Account() {
  const { user, logout } = useAuth();
  return (
    <>
      <PageHead section="WORKSPACE" title="Account settings" />
      <section className="card padded">
        <h2>{user.name}</h2>
        <p>{user.email}</p>
        <Badge>{user.role}</Badge>
        <hr />
        <div className="actions">
          <Button variant="outline" onClick={themeToggle}>
            Toggle theme
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              logout().catch(() =>
                notify('Server logout could not be confirmed.'),
              )
            }
          >
            Sign out
          </Button>
        </div>
      </section>
    </>
  );
}
export function AdminOnly({ children }) {
  return useAuth().user?.role === 'ADMIN' ? (
    children
  ) : (
    <PageHead
      section="Workspace"
      title="Access restricted"
      description="Administrator access is required."
    />
  );
}
