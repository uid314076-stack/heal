import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ClinicProvider } from './context/ClinicContext';
import { useClinic } from './context/clinicContextCore';
import { canAccessRoute, ROLE_HIERARCHY } from './lib/rbac';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { OpRegistrationPage } from './pages/OpRegistrationPage';
import { DoctorCalendarPage } from './pages/DoctorCalendarPage';
import { TokenQueuePage } from './pages/TokenQueuePage';
import { Patient360Page } from './pages/Patient360Page';
import { DoctorEmrPage } from './pages/DoctorEmrPage';
import { LaboratoryPage } from './pages/LaboratoryPage';
import { PharmacyPage } from './pages/PharmacyPage';
import { NursingVitalsPage } from './pages/NursingVitalsPage';
import { NursingMedAdminPage } from './pages/NursingMedAdminPage';
import { NursingAdvicePage } from './pages/NursingAdvicePage';
import { NursingProcedurePage } from './pages/NursingProcedurePage';
import { NursingObservationPage } from './pages/NursingObservationPage';
import { BillingPage } from './pages/BillingPage';
import { FollowUpPage } from './pages/FollowUpPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { UsersStaffPage } from './pages/UsersStaffPage';
import { DepartmentsPage } from './pages/DepartmentsPage';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-6">
          <div className="bg-white rounded-2xl border border-[#E9DFCE] p-6 max-w-md w-full space-y-3 shadow-md">
            <h2 className="font-heal-display text-xl font-bold text-[#24160C]">HEAL Clinic — Session Recovery</h2>
            <p className="text-xs text-[#6E5641]">{this.state.error.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-full bg-[#F5B461] text-white text-xs font-bold cursor-pointer"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const SessionLoadingScreen: React.FC = () => (
  <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-6">
    <div className="bg-white rounded-2xl border border-[#E9DFCE] px-6 py-4 shadow-sm text-xs font-semibold text-[#6E5641]">
      Connecting to HEAL Clinic...
    </div>
  </div>
);

const GuardedRoute: React.FC<{ path: string; element: React.ReactElement }> = ({ path, element }) => {
  const { currentUser, sessionReady } = useClinic();
  if (!sessionReady) return <SessionLoadingScreen />;
  if (!currentUser) return <Navigate to="/login" replace />;
  if (!canAccessRoute(currentUser.role, path)) {
    return <Navigate to={ROLE_HIERARCHY[currentUser.role].landingRoute} replace />;
  }
  return element;
};

const RootRedirect: React.FC = () => {
  const { currentUser, sessionReady } = useClinic();
  if (!sessionReady) return <SessionLoadingScreen />;
  if (!currentUser) return <Navigate to="/login" replace />;
  return <Navigate to={ROLE_HIERARCHY[currentUser.role].landingRoute} replace />;
};

export function App() {
  return (
    <ErrorBoundary>
      <ClinicProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<RootRedirect />} />
            <Route path="/dashboard" element={<GuardedRoute path="/dashboard" element={<DashboardPage />} />} />
            <Route path="/op-registration" element={<GuardedRoute path="/op-registration" element={<OpRegistrationPage />} />} />
            <Route path="/appointments" element={<GuardedRoute path="/appointments" element={<DoctorCalendarPage />} />} />
            <Route path="/token-queue" element={<GuardedRoute path="/token-queue" element={<TokenQueuePage />} />} />
            <Route path="/patients" element={<GuardedRoute path="/patients" element={<Patient360Page />} />} />
            <Route path="/doctor-emr" element={<GuardedRoute path="/doctor-emr" element={<DoctorEmrPage />} />} />
            <Route path="/laboratory" element={<GuardedRoute path="/laboratory" element={<LaboratoryPage />} />} />
            <Route path="/pharmacy" element={<GuardedRoute path="/pharmacy" element={<PharmacyPage />} />} />
            <Route path="/nursing/vitals" element={<GuardedRoute path="/nursing/vitals" element={<NursingVitalsPage />} />} />
            <Route path="/nursing/med-admin" element={<GuardedRoute path="/nursing/med-admin" element={<NursingMedAdminPage />} />} />
            <Route path="/nursing/advice" element={<GuardedRoute path="/nursing/advice" element={<NursingAdvicePage />} />} />
            <Route path="/nursing/procedures" element={<GuardedRoute path="/nursing/procedures" element={<NursingProcedurePage />} />} />
            <Route path="/nursing/observation" element={<GuardedRoute path="/nursing/observation" element={<NursingObservationPage />} />} />
            <Route path="/billing" element={<GuardedRoute path="/billing" element={<BillingPage />} />} />
            <Route path="/follow-up" element={<GuardedRoute path="/follow-up" element={<FollowUpPage />} />} />
            <Route path="/reports" element={<GuardedRoute path="/reports" element={<ReportsPage />} />} />
            <Route path="/settings" element={<GuardedRoute path="/settings" element={<SettingsPage />} />} />
            <Route path="/users-staff" element={<GuardedRoute path="/users-staff" element={<UsersStaffPage />} />} />
            <Route path="/departments" element={<GuardedRoute path="/departments" element={<DepartmentsPage />} />} />
            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </BrowserRouter>
      </ClinicProvider>
    </ErrorBoundary>
  );
}

export default App;
