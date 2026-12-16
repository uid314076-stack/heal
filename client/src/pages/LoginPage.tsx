import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Building2, KeyRound, ShieldCheck } from 'lucide-react';
import { useClinic } from '../context/clinicContextCore';
import { api, type DemoPersonasPayload } from '../lib/api';
import { ROLE_HIERARCHY } from '../lib/rbac';
import { HealBrandLockup, HealWatermarkPattern } from '../components/HealBrand';

export const LoginPage: React.FC = () => {
  const { db, login, demoLogin, demoMode } = useClinic();
  const navigate = useNavigate();

  const [empCode, setEmpCode] = useState('EMP-REC-014');
  const branchId = db.branches[0]?.id || '';
  const [password, setPassword] = useState('Heal@123');
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoDirectory, setDemoDirectory] = useState<DemoPersonasPayload | null>(null);

  // The demo grid and branch label render before any session exists, so they
  // come from the public demo-personas endpoint rather than the bootstrap db.
  useEffect(() => {
    if (!demoMode) return;
    let cancelled = false;
    api
      .demoPersonas()
      .then((payload) => {
        if (!cancelled) setDemoDirectory(payload);
      })
      .catch(() => {
        // Demo directory is optional; the grid simply stays empty.
      });
    return () => {
      cancelled = true;
    };
  }, [demoMode]);

  const demoPersonas = demoDirectory?.personas ?? [];
  const staffOptions = demoPersonas.length > 0 ? demoPersonas : db.staff;
  const branchDisplay = demoDirectory?.branch ?? db.branches[0] ?? null;

  const handleSelectStaff = (staffId: string) => {
    setSelectedStaffId(staffId);
    const chosen = staffOptions.find((s) => s.id === staffId);
    if (chosen) {
      setEmpCode(chosen.employeeCode);
      setPassword('Heal@123');
      setError('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!empCode.trim() || !password) {
      setError('Enter employee code and password.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const result = await login(empCode.trim(), password, remember, branchId);
      if (!result.ok || !result.user) {
        setError(result.error || 'Sign in failed.');
        return;
      }
      navigate(ROLE_HIERARCHY[result.user.role].landingRoute);
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (staffId: string) => {
    const persona = demoPersonas.find((s) => s.id === staffId);
    if (!persona) return;
    const result = await demoLogin(persona.employeeCode, remember);
    if (!result.ok || !result.user) {
      setError(result.error || 'Sign in failed.');
      return;
    }
    navigate(ROLE_HIERARCHY[result.user.role].landingRoute);
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#24160C] flex flex-col">
      {/* Top Editorial Nav Bar matching HEAL Aesthetic Clinic */}
      <header className="bg-white/95 backdrop-blur-xs border-b border-[#EDE4D6] px-4 sm:px-6 md:px-12 py-3.5 flex items-center justify-between gap-3">
        <HealBrandLockup />
        <div className="hidden md:flex items-center gap-7 text-xs font-semibold text-[#5C3A1B]">
          <span>Clinic Core</span>
          <span>Reception &amp; OPD</span>
          <span>Nursing Station</span>
          <span>Doctor EMR</span>
          <span className="border-b-2 border-[#8B5A2B] pb-1 text-[#24160C]">Staff Portal</span>
        </div>
      </header>

      <div className="flex-1 max-w-6xl w-full mx-auto px-4 md:px-8 py-6 space-y-6">
        {/* Hero Split Banner */}
        <div className="bg-white rounded-3xl border border-[#E9DFCE] shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Hero Copy + Sign In */}
          <div className="lg:col-span-6 p-5 sm:p-7 md:p-10 flex flex-col justify-between">
            <div>
              <h1 className="font-heal-display text-3xl sm:text-4xl md:text-5xl font-semibold text-[#1D130B] leading-[1.08]">
                Reveal
                <br />
                Your Glow
              </h1>
              <p className="text-xs text-[#6E5641] mt-3 max-w-md leading-relaxed">
                HEAL Aesthetic Clinic Core — unified Outpatient Registration, Token Queue, Doctor EMR, Nursing Station, Billing &amp; Patient Engagement.
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-3.5 max-w-sm">
                <div>
                  <label className="block text-xs font-semibold text-[#5C3A1B] mb-1">Select Staff Role (Auto-Fill)</label>
                  <select
                    value={selectedStaffId}
                    onChange={(e) => handleSelectStaff(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DFD1BC] bg-[#FAF7F2] text-sm font-semibold text-[#24160C] focus:outline-none focus:ring-2 focus:ring-[#F5B461]"
                  >
                    <option value="">-- Choose Doctor / Nurse / Reception / Admin --</option>
                    {staffOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} — {ROLE_HIERARCHY[s.role].label} ({s.employeeCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C3A1B] mb-1">Employee Code</label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#8B5A2B] absolute left-3 top-2.5" />
                    <input
                      value={empCode}
                      onChange={(e) => {
                        setEmpCode(e.target.value);
                        setError('');
                      }}
                      placeholder="e.g. EMP-REC-014, SINI001"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DFD1BC] bg-[#FAF7F2] text-sm focus:outline-none focus:ring-2 focus:ring-[#F5B461]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C3A1B] mb-1">Password</label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#8B5A2B] absolute left-3 top-2.5" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setError('');
                      }}
                      placeholder="Enter your password"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DFD1BC] bg-[#FAF7F2] text-sm focus:outline-none focus:ring-2 focus:ring-[#F5B461]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C3A1B] mb-1">Clinic Branch</label>
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#DFD1BC] bg-[#FAF7F2] text-sm font-semibold text-[#24160C]">
                    <Building2 className="w-4 h-4 text-[#8B5A2B]" />
                    <span>{branchDisplay ? `${branchDisplay.name} (${branchDisplay.city})` : 'Default branch'}</span>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-[#6E5641] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="rounded border-[#DFD1BC] text-[#8B5A2B]"
                  />
                  Remember session in browser cookie (7 days)
                </label>

                {error && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-2">{error}</div>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto px-8 py-3 rounded-full bg-[#8B5A2B] hover:bg-[#6E451E] disabled:opacity-60 text-white font-extrabold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 shadow-md cursor-pointer transition-colors"
                >
                  {submitting ? 'SIGNING IN...' : 'SIGN IN'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>

            <div className="mt-6 pt-4 border-t border-[#F0E7D9] text-[11px] text-[#7A5C43] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#8B5A2B] shrink-0 mt-0.5" />
              <span>
                Session sign-in is handled by the clinic API (HttpOnly session cookie); clinical data is served by the API snapshot.
              </span>
            </div>
          </div>

          {/* Right Brand Portrait with Repeating Capsule-H Monogram Watermark */}
          <div className="lg:col-span-6 relative bg-white min-h-[300px] lg:min-h-[420px] flex items-end justify-center overflow-hidden">
            <div className="absolute inset-x-4 top-8 bottom-4 opacity-80 pointer-events-none">
              <HealWatermarkPattern />
            </div>
            <img
              src="/images/heal-doctor-hero.jpg"
              alt="HEAL Aesthetic Clinic Doctor"
              className="relative z-10 max-h-[410px] w-auto object-contain select-none mix-blend-multiply"
            />
          </div>
        </div>

        {/* 1-Click Role Demo Grid for Investors (server demo mode only) */}
        {demoMode && (
          <div className="bg-white rounded-3xl border border-[#E9DFCE] p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-heal-display text-xl font-bold text-[#24160C]">1-Click Role Demo (RBAC Hierarchy)</h2>
                <p className="text-xs text-[#7A5C43]">
                  Select any staff persona to preview their exact landing screen, sidebar visibility, and data powers.
                </p>
              </div>
            </div>

            <div className="space-y-5">
              {[
                {
                  heading: 'Admin & Branch Leadership',
                  roles: ['super_admin', 'branch_manager'],
                },
                {
                  heading: 'Consultant Doctors (4 Aesthetic Specialists)',
                  roles: ['doctor'],
                },
                {
                  heading: 'Front Desk (3 Receptionists) & Nursing Station (3 Nurses)',
                  roles: ['receptionist', 'nurse'],
                },
                {
                  heading: 'Pharmacy (2), Laboratory (2), Billing Cashier & Care Coordination',
                  roles: ['pharmacist', 'lab_tech', 'cashier', 'coordinator'],
                },
              ].map((group) => {
                const members = demoPersonas.filter((s) => group.roles.includes(s.role));
                return (
                  <div key={group.heading} className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#8B5A2B]">
                      {group.heading}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {members.map((st) => {
                        const meta = ROLE_HIERARCHY[st.role];
                        const isAdmin = st.role === 'super_admin' || st.role === 'branch_manager';
                        const dept =
                          st.departmentName ??
                          (st.departmentId ? db.departments.find((d) => d.id === st.departmentId)?.name ?? null : null);
                        return (
                          <button
                            key={st.id}
                            onClick={() => void quickLogin(st.id)}
                            className={`text-left p-3.5 rounded-2xl border transition-all group cursor-pointer ${
                              isAdmin
                                ? 'border-[#8B5A2B] bg-[#FAF4EA] hover:bg-[#F5E7D2]'
                                : 'border-[#E9DFCE] hover:border-[#8B5A2B] hover:bg-[#FAF4EA]'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white text-[#8B5A2B] border border-[#E6D5BA] group-hover:bg-[#F5B461] group-hover:text-white">
                                {meta.tierName.split('—')[0]}
                              </span>
                              <span className="text-[10px] font-mono text-[#9A8068]">{st.employeeCode}</span>
                            </div>
                            <div className="font-bold text-sm text-[#24160C] mt-2">{st.fullName}</div>
                            <div className="text-xs text-[#8B5A2B] font-semibold">
                              {dept ? `${meta.label.replace(' (Consultant)', '')} • ${dept}` : meta.label}
                            </div>
                            <div className="text-[11px] text-[#7A5C43] mt-1 truncate" title={meta.dataScopeLabel}>
                              {meta.dataScopeLabel}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
