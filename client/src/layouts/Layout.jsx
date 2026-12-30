import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ICONS = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z" />,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  wallet: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M16 12h.01M2 10h20" /></>,
  chart: <><path d="M3 3v18h18" /><path d="M7 14l4-4 4 4 5-6" /></>,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
};

const Icon = ({ name }) => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICONS[name]}
  </svg>
);

const TITLES = {
  '/': 'Dashboard',
  '/employees': 'Employees',
  '/attendance': 'Attendance',
  '/leave': 'Leave Requests',
  '/payroll': 'Sample Payroll',
  '/analytics': 'Workforce Analytics',
  '/notifications': 'Notifications',
  '/profile': 'Profile & Security',
};

const Layout = () => {
  const { user, logout, hasRole } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navItems = [
    { name: 'Dashboard', path: '/', icon: 'home' },
    ...(hasRole('admin', 'manager') ? [{ name: 'Employees', path: '/employees', icon: 'users' }] : []),
    { name: 'Attendance', path: '/attendance', icon: 'clock' },
    { name: 'Leave', path: '/leave', icon: 'calendar' },
    { name: 'Payroll', path: '/payroll', icon: 'wallet' },
    ...(hasRole('admin', 'manager') ? [{ name: 'Analytics', path: '/analytics', icon: 'chart' }] : []),
    { name: 'Notifications', path: '/notifications', icon: 'bell' },
    { name: 'Profile', path: '/profile', icon: 'user' },
  ];

  const pageTitle = TITLES[location.pathname]
    || (location.pathname.startsWith('/employees/') ? 'Employee Profile'
      : location.pathname.startsWith('/payslip/') ? 'Sample Payslip' : 'SmartPay');

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen bg-[#f5f7fa] text-[#17202a]">
      {drawerOpen && (
        <div
          className="fixed inset-0 bg-slate-900/30 z-30 md:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <aside className={`fixed md:sticky top-0 left-0 h-screen w-60 bg-white border-r border-slate-200 z-40 flex flex-col transform transition-transform md:translate-x-0 ${drawerOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-5 border-b border-slate-100 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#1e3a5f] text-white font-bold text-sm flex items-center justify-center">
            SP
          </div>
          <div>
            <div className="text-base font-bold text-slate-900 leading-tight">SmartPay</div>
            <div className="text-[11px] text-slate-500">HR &amp; Sample Payroll</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium ${
                  isActive
                    ? 'bg-[#edf2f7] text-[#1e3a5f]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              <Icon name={item.icon} />
              <span>{item.name}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
          Payroll figures are sample calculations only — not legal tax compliance.
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Icon name="menu" />
            </button>
            <h1 className="text-lg font-semibold text-slate-900 truncate">{pageTitle}</h1>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-block px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide rounded-full bg-slate-100 text-slate-600">
              {user?.role}
            </span>
            <Link to="/profile" className="flex items-center gap-2 text-sm text-slate-700 hover:text-slate-900">
              <span className="w-8 h-8 rounded-full bg-[#1e3a5f] text-white text-xs font-semibold flex items-center justify-center">
                {user?.name?.charAt(0)?.toUpperCase() || 'U'}
              </span>
              <span className="hidden sm:inline font-medium">{user?.name}</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
            >
              Logout
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default Layout;
