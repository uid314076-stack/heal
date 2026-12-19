import React from 'react';
import { AppShell } from '../components/AppShell';
import { DepartmentsClinicalServicesPanel } from '../components/DepartmentsClinicalServicesPanel';

export const DepartmentsPage: React.FC = () => {
  return (
    <AppShell
      title="Departments & Clinical Services"
      subtitle="Master configuration for clinical departments, doctors, queue rules, and service charges"
    >
      <div className="p-4 md:p-6 max-w-[1400px] mx-auto">
        <DepartmentsClinicalServicesPanel />
      </div>
    </AppShell>
  );
};
