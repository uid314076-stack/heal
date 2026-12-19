import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Building2,
  Calendar,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  Database,
  FileBarChart2,
  FlaskConical,
  HelpCircle,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  MessageSquareHeart,
  Pill,
  RefreshCw,
  Search,
  Settings,
  Users,
  Stethoscope,
  Syringe,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useClinic } from '../context/clinicContextCore';
import { canAccessRoute, ROLE_HIERARCHY } from '../lib/rbac';
import { getAllCookiesMap } from '../lib/cookies';
import { HealBrandLockup } from './HealBrand';

interface AppShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ title, subtitle, children }) => {
  const {
    db,
    currentUser,
    activeBranchId,
    loginAs,
    logout,
    resetDemoDatabase,
    toast,
    clearToast,
    demoMode,
  } = useClinic();
  const navigate = useNavigate();

  const [recOpen, setRecOpen] = useState(true);
  const [nurseOpen, setNurseOpen] = useState(true);
  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const [showNotif, setShowNotif] = useState(false);
  const [showStorageModal, setShowStorageModal] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  if (!currentUser) return null;

  const roleMeta = ROLE_HIERARCHY[currentUser.role];
  const activeBranch = db.branches.find((b) => b.id === activeBranchId) || db.branches[0];

  const adverseObs = db.observations.filter(
    (o) => o.branchId === activeBranchId && o.doctorReviewStatus === 'Pending Doctor Review'
  );
  const delayedTokens = db.tokens.filter((t) => {
    if (t.branchId !== activeBranchId || t.status === 'completed' || t.status === 'cancelled') return false;
    const mins = (Date.now() - new Date(t.issuedAt).getTime()) / 60_000;
    return mins > 30;
  });
  const negFeedback = db.feedbacks.filter((f) => f.branchId === activeBranchId && f.rating <= 2 && !f.resolved);
  const alertCount = adverseObs.length + delayedTokens.length + negFeedback.length;

  const navItemClass = (isActive: boolean) =>
    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
      isActive
        ? 'bg-gradient-to-r from-[#C8843A] to-[#F5B461] text-[#24160C] font-bold shadow-sm'
        : 'text-[#EADFD0] hover:bg-white/10 hover:text-white'
    }`;

  const handleRoleSwitch = (staffId: string) => {
    const target = db.staff.find((s) => s.id === staffId);
    if (!target) return;
    loginAs(target.id, target.allBranchesAccess ? activeBranchId : target.defaultBranchId);
    setShowRoleMenu(false);
    navigate(ROLE_HIERARCHY[target.role].landingRoute);
  };

  const nowFormatted = new Date().toLocaleString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const renderSidebarContent = (onNavClick?: () => void) => (
    <>
      <div>
        <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between gap-2">
          <HealBrandLockup dark />
          {onNavClick && (
            <button
              type="button"
              onClick={onNavClick}
              className="lg:hidden p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              aria-label="Close navigation menu"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav className="p-2.5 space-y-1">
          {canAccessRoute(currentUser.role, '/dashboard') && (
            <NavLink to="/dashboard" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span>Dashboard</span>
            </NavLink>
          )}

          {(canAccessRoute(currentUser.role, '/op-registration') ||
            canAccessRoute(currentUser.role, '/token-queue') ||
            canAccessRoute(currentUser.role, '/appointments') ||
            canAccessRoute(currentUser.role, '/patients') ||
            canAccessRoute(currentUser.role, '/follow-up')) && (
            <div className="pt-1">
              <button
                onClick={() => setRecOpen((v) => !v)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[11px] font-semibold uppercase tracking-wider text-[#F5B461] bg-white/5 hover:bg-white/10 cursor-pointer"
              >
                <span>Reception &amp; OPD</span>
                {recOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>
              {recOpen && (
                <div className="mt-1 space-y-0.5 pl-1">
                  {canAccessRoute(currentUser.role, '/op-registration') && (
                    <NavLink to="/op-registration" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                      <UserPlus className="w-4 h-4 shrink-0" />
                      <span>OP Registration</span>
                    </NavLink>
                  )}
                  {canAccessRoute(currentUser.role, '/token-queue') && (
                    <NavLink to="/token-queue" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                      <ListOrdered className="w-4 h-4 shrink-0" />
                      <span>Token &amp; Queue</span>
                    </NavLink>
                  )}
                  {canAccessRoute(currentUser.role, '/appointments') && (
                    <NavLink to="/appointments" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                      <Calendar className="w-4 h-4 shrink-0" />
                      <span>Doctor Calendar</span>
                    </NavLink>
                  )}
                  {canAccessRoute(currentUser.role, '/patients') && (
                    <NavLink to="/patients" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                      <Search className="w-4 h-4 shrink-0" />
                      <span>Patient 360°</span>
                    </NavLink>
                  )}
                  {canAccessRoute(currentUser.role, '/follow-up') && (
                    <NavLink to="/follow-up" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                      <MessageSquareHeart className="w-4 h-4 shrink-0" />
                      <span>Follow-Up &amp; Feedback</span>
                    </NavLink>
                  )}
                </div>
              )}
            </div>
          )}

          {(canAccessRoute(currentUser.role, '/nursing/vitals') ||
            canAccessRoute(currentUser.role, '/nursing/procedures') ||
            canAccessRoute(currentUser.role, '/nursing/observation')) && (
            <div className="pt-1">
              <button
                onClick={() => setNurseOpen((v) => !v)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[11px] font-semibold uppercase tracking-wider text-[#E5C69A] bg-white/5 hover:bg-white/10 cursor-pointer"
              >
                <span>Nursing Station</span>
                {nurseOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>
              {nurseOpen && (
                <div className="mt-1 space-y-0.5 pl-1">
                  {canAccessRoute(currentUser.role, '/nursing/vitals') && (
                    <NavLink to="/nursing/vitals" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                      <Activity className="w-4 h-4 shrink-0" />
                      <span>Vitals &amp; Triage</span>
                    </NavLink>
                  )}
                  {canAccessRoute(currentUser.role, '/nursing/med-admin') && (
                    <NavLink to="/nursing/med-admin" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                      <Pill className="w-4 h-4 shrink-0" />
                      <span>Medication Admin</span>
                    </NavLink>
                  )}
                  {canAccessRoute(currentUser.role, '/nursing/advice') && (
                    <NavLink to="/nursing/advice" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                      <Bell className="w-4 h-4 shrink-0" />
                      <span>Treatment &amp; Advice</span>
                    </NavLink>
                  )}
                  {canAccessRoute(currentUser.role, '/nursing/procedures') && (
                    <NavLink to="/nursing/procedures" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                      <Syringe className="w-4 h-4 shrink-0" />
                      <span>Procedure &amp; Dressing</span>
                    </NavLink>
                  )}
                  {canAccessRoute(currentUser.role, '/nursing/observation') && (
                    <NavLink to="/nursing/observation" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                      <ClipboardCheck className="w-4 h-4 shrink-0" />
                      <span>Observation</span>
                    </NavLink>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="pt-1 space-y-0.5">
            {canAccessRoute(currentUser.role, '/doctor-emr') && (
              <NavLink to="/doctor-emr" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                <Stethoscope className="w-4 h-4 shrink-0" />
                <span>Doctor (EMR)</span>
              </NavLink>
            )}
            {canAccessRoute(currentUser.role, '/laboratory') && (
              <NavLink to="/laboratory" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                <FlaskConical className="w-4 h-4 shrink-0" />
                <span>Laboratory</span>
              </NavLink>
            )}
            {canAccessRoute(currentUser.role, '/pharmacy') && (
              <NavLink to="/pharmacy" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                <Pill className="w-4 h-4 shrink-0" />
                <span>Pharmacy</span>
              </NavLink>
            )}
            {canAccessRoute(currentUser.role, '/billing') && (
              <NavLink to="/billing" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                <CreditCard className="w-4 h-4 shrink-0" />
                <span>Billing &amp; Payments</span>
              </NavLink>
            )}
            {canAccessRoute(currentUser.role, '/reports') && (
              <NavLink to="/reports" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                <FileBarChart2 className="w-4 h-4 shrink-0" />
                <span>Reports &amp; Audit</span>
              </NavLink>
            )}
            {(canAccessRoute(currentUser.role, '/settings') ||
              canAccessRoute(currentUser.role, '/users-staff') ||
              canAccessRoute(currentUser.role, '/departments')) && (
              <div className="pt-2">
                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#F5B461]/80">
                  Settings
                </div>
                {canAccessRoute(currentUser.role, '/settings') && (
                  <NavLink to="/settings" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                    <Settings className="w-4 h-4 shrink-0" />
                    <span>System Settings</span>
                  </NavLink>
                )}
                {canAccessRoute(currentUser.role, '/users-staff') && (
                  <NavLink to="/users-staff" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                    <Users className="w-4 h-4 shrink-0" />
                    <span>Users &amp; Staff</span>
                  </NavLink>
                )}
                {canAccessRoute(currentUser.role, '/departments') && (
                  <NavLink to="/departments" onClick={onNavClick} className={({ isActive }) => navItemClass(isActive)}>
                    <Building2 className="w-4 h-4 shrink-0" />
                    <span>Departments &amp; Services</span>
                  </NavLink>
                )}
              </div>
            )}
          </div>
        </nav>
      </div>

      <div className="p-3 border-t border-white/10 bg-[#180E07]/80">
        <div className="text-[10px] uppercase tracking-wider text-[#F5B461] font-semibold">
          {roleMeta.tierName}
        </div>
        <div className="text-xs text-[#EADFD0] mt-0.5 truncate">{roleMeta.label}</div>
        <div className="text-[10px] text-[#E5C69A] mt-0.5 leading-snug">{roleMeta.dataScopeLabel}</div>
        <button
          onClick={() => {
            onNavClick?.();
            setShowStorageModal(true);
          }}
          className="mt-2 w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-[11px] text-[#FAF5EE] transition-colors cursor-pointer"
        >
          <Database className="w-3.5 h-3.5 text-[#F5B461]" />
          <span>Storage &amp; Demo Reset</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF7F2]">
      {/* Fixed Espresso-Bronze Desktop Sidebar (hidden below lg) */}
      <aside className="no-print hidden lg:flex w-60 shrink-0 bg-gradient-to-b from-[#1E1209] via-[#2C1B0E] to-[#442A15] text-[#FAF5EE] flex-col justify-between sticky top-0 h-screen overflow-y-auto border-r border-[#5E3B1E]/50">
        {renderSidebarContent()}
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#1E1209]/60 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] bg-gradient-to-b from-[#1E1209] via-[#2C1B0E] to-[#442A15] text-[#FAF5EE] flex flex-col justify-between h-full overflow-y-auto shadow-2xl border-r border-[#5E3B1E]/50 z-10">
            {renderSidebarContent(() => setMobileNavOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Warm Bronze Header Bar */}
        <header className="no-print bg-gradient-to-r from-[#5A3718] via-[#754922] to-[#8B5A2B] text-white px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 sm:gap-3 shadow-sm sticky top-0 z-30">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden mt-0.5 sm:mt-0 p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0 cursor-pointer"
              aria-label="Open clinic menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h1 className="font-heal-display text-base sm:text-lg lg:text-xl font-bold tracking-tight leading-snug break-words">
                  {title}
                </h1>
                <span className="hidden md:inline-block text-[10px] px-2.5 py-0.5 rounded-full bg-[#F5B461]/25 text-[#FDE8C8] font-semibold max-w-full truncate">
                  Scope: {roleMeta.dataScopeLabel}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[#F5E6D3]/85 truncate">{subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 flex-wrap shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 bg-white/10 border border-white/20 rounded-full px-3 py-1.5 text-xs">
              <Building2 className="w-3.5 h-3.5 text-[#F5B461]" />
              <span className="font-semibold">{activeBranch?.name || 'HEAL Aesthetic Clinic'}</span>
            </div>

            <div className="hidden xl:flex items-center gap-1.5 bg-white/10 border border-white/15 rounded-full px-3 py-1.5 text-xs text-[#F5E6D3]">
              <span>{nowFormatted}</span>
            </div>


            <div className="relative">
              <button
                onClick={() => setShowNotif((v) => !v)}
                className="relative p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
                title="Clinical & Queue Alerts"
              >
                <Bell className="w-4 h-4" />
                {alertCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#F5B461] text-[#24160C] text-[10px] font-extrabold flex items-center justify-center">
                    {alertCount}
                  </span>
                )}
              </button>
              {showNotif && (
                <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-2rem))] bg-white text-[#2A1D13] rounded-2xl shadow-xl border border-[#E6D9C7] p-3 z-50">
                  <div className="flex items-center justify-between pb-2 border-b border-[#EFE6D8]">
                    <span className="font-bold text-sm">Live Clinic Alerts</span>
                    <button onClick={() => setShowNotif(false)} className="text-slate-400 hover:text-slate-600">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="mt-2 space-y-2 max-h-64 overflow-y-auto text-xs">
                    {adverseObs.map((o) => {
                      const pat = db.patients.find((p) => p.id === o.patientId);
                      return (
                        <div key={o.id} className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-900">
                          <div className="font-semibold">Doctor Review Required (Observation)</div>
                          <div>{pat?.fullName} • {o.adverseDetails || 'Adverse event logged'}</div>
                        </div>
                      );
                    })}
                    {delayedTokens.map((t) => (
                      <div key={t.id} className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                        <div className="font-semibold">Token {t.tokenNumber} Delayed (&gt;30 min)</div>
                        <div>Location: {t.currentLocation.replace('_', ' ')}</div>
                      </div>
                    ))}
                    {negFeedback.map((f) => (
                      <div key={f.id} className="p-2 rounded-lg bg-orange-50 border border-orange-200 text-orange-900">
                        <div className="font-semibold">Negative Feedback ({f.rating}/5)</div>
                        <div>{f.comment}</div>
                      </div>
                    ))}
                    {alertCount === 0 && (
                      <div className="text-center py-4 text-slate-400">No active alerts right now.</div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => setShowStorageModal(true)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
              title="Inspect Cookies, localStorage & sessionStorage"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <div className="relative">
              <button
                onClick={() => setShowRoleMenu((v) => !v)}
                className={`flex items-center gap-2 bg-[#FAF7F2] text-[#24160C] rounded-full px-2.5 sm:px-3 py-1 text-left shadow-sm hover:bg-white cursor-pointer max-w-full ${demoMode ? '' : 'cursor-default'}`}
              >
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#8B5A2B] to-[#C8843A] text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {currentUser.fullName.slice(0, 2).toUpperCase()}
                </div>
                <div className="leading-tight min-w-0">
                  <div className="text-xs font-bold truncate max-w-[110px] sm:max-w-none">{currentUser.fullName}</div>
                  <div className="hidden sm:block text-[10px] text-[#7A5C43] truncate">
                    {roleMeta.label} • {currentUser.employeeCode}
                  </div>
                </div>
                {demoMode && <ChevronDown className="w-3.5 h-3.5 text-[#7A5C43] shrink-0" />}
              </button>

              {showRoleMenu && (
                <div className="absolute right-0 mt-2 w-[min(18rem,calc(100vw-2rem))] bg-white text-[#2A1D13] rounded-2xl shadow-xl border border-[#E6D9C7] p-2 z-50">
                  {demoMode && (
                    <>
                      <div className="px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8B5A2B] flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-[#8B5A2B]" />
                        Switch Role (Investor Demo)
                      </div>
                      <div className="max-h-72 overflow-y-auto divide-y divide-[#F3ECE1]">
                        {db.staff.map((st) => {
                          const active = st.id === currentUser.id;
                          return (
                            <button
                              key={st.id}
                              onClick={() => handleRoleSwitch(st.id)}
                              className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between text-xs hover:bg-[#FAF4EA] cursor-pointer ${
                                active ? 'bg-[#FAF4EA] font-semibold text-[#6E451E]' : ''
                              }`}
                            >
                              <div>
                                <div>{st.fullName}</div>
                                <div className="text-[10px] text-[#7A5C43]">
                                  {ROLE_HIERARCHY[st.role].label} • {st.employeeCode}
                                </div>
                              </div>
                              {active && <span className="text-[10px] bg-[#8B5A2B] text-white px-2 py-0.5 rounded-full">Active</span>}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                  <div className={`pt-2 mt-1 border-t border-[#EFE6D8] flex gap-1.5 ${demoMode ? '' : 'pt-0 mt-0 border-t-0'}`}>
                    <button
                      onClick={() => {
                        logout();
                        navigate('/login');
                      }}
                      className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 p-3 sm:p-4 lg:p-5 overflow-x-hidden">{children}</main>
      </div>

      {/* Toast */}
      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 bg-[#24160C] text-[#FAF5EE] px-4 py-3 rounded-2xl shadow-2xl border border-[#F5B461]/50 flex items-center gap-3 max-w-md">
          <div className="w-2.5 h-2.5 rounded-full bg-[#F5B461] shrink-0" />
          <span className="text-xs font-medium">{toast}</span>
          <button onClick={clearToast} className="text-[#D6C5AD] hover:text-white ml-2">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Storage Inspector */}
      {showStorageModal && (
        <div className="no-print fixed inset-0 z-50 bg-[#24160C]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#E6D9C7] max-w-2xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#EFE6D8] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#24160C]">Simulated Backend &amp; Browser Storage Inspector</h2>
                <p className="text-xs text-[#7A5C43]">
                  Pure React MVP persisted live across Cookies, localStorage, and sessionStorage.
                </p>
              </div>
              <button onClick={() => setShowStorageModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#FAF4EA] border border-[#E6D5BA]">
                <div className="font-bold text-[#6E451E] mb-1">1. Document Cookies</div>
                <p className="text-[#8B5A2B] mb-2">Auth session, branch &amp; remember-me</p>
                <pre className="bg-white p-2 rounded border border-[#E6D5BA] text-[10px] overflow-x-auto max-h-32">
                  {JSON.stringify(getAllCookiesMap(), null, 2)}
                </pre>
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="font-bold text-emerald-900 mb-1">2. localStorage DB</div>
                <p className="text-emerald-700 mb-2">Patients, visits, tokens, vitals, bills</p>
                <div className="bg-white p-2 rounded border border-emerald-100 text-[11px] space-y-1">
                  <div>Patients: <strong>{db.patients.length}</strong></div>
                  <div>Visits: <strong>{db.visits.length}</strong></div>
                  <div>Queue Tokens: <strong>{db.tokens.length}</strong></div>
                  <div>Invoices: <strong>{db.invoices.length}</strong></div>
                  <div>Follow-ups: <strong>{db.followUps.length}</strong></div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                <div className="font-bold text-amber-900 mb-1">3. sessionStorage</div>
                <p className="text-amber-700 mb-2">Handovers &amp; unsaved form drafts</p>
                <div className="bg-white p-2 rounded border border-amber-100 text-[10px] max-h-32 overflow-y-auto">
                  {Object.keys(sessionStorage).length === 0
                    ? 'No active drafts in this tab yet.'
                    : Object.keys(sessionStorage).map((k) => <div key={k} className="truncate">• {k}</div>)}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#EFE6D8]">
              <button
                onClick={() => {
                  resetDemoDatabase();
                  setShowStorageModal(false);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reset Demo Database to Seed State
              </button>
              <button
                onClick={() => setShowStorageModal(false)}
                className="px-4 py-2 rounded-full bg-[#FAF4EA] hover:bg-[#EFE6D8] text-[#6E451E] text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
