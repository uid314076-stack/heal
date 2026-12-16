import React from 'react';
import {
  LayoutDashboard,
  Users,
  Calendar,
  HeartPulse,
  Pill,
  FlaskConical,
  Stethoscope,
  FileText,
  CreditCard,
  Box,
  BarChart2,
  Settings,
  Building2,
  ChevronRight,
} from 'lucide-react';

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'patients', label: 'Patients', icon: Users },
  { id: 'appointments', label: 'Appointments', icon: Calendar },
  { id: 'clinical', label: 'Clinical', icon: HeartPulse, children: [
    { id: 'consultation', label: 'Consultation', icon: Stethoscope },
    { id: 'vitals', label: 'Vitals', icon: HeartPulse },
    { id: 'orders', label: 'Orders', icon: FileText },
  ]},
  { id: 'lab', label: 'Laboratory', icon: FlaskConical },
  { id: 'pharmacy', label: 'Pharmacy', icon: Pill },
  { id: 'billing', label: 'Billing & Payments', icon: CreditCard, active: true },
  { id: 'inventory', label: 'Inventory', icon: Box },
  { id: 'reports', label: 'Reports', icon: BarChart2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function NavItem({ item, level = 0, onClick }) {
  const Icon = item.icon;
  const hasChildren = item.children && item.children.length > 0;
  const isActive = item.active;

  return (
    <div className={`group ${hasChildren ? 'relative' : ''}`}>
      <button
        onClick={() => !hasChildren && onClick?.(item.id)}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
          isActive
            ? 'bg-gradient-to-r from-[#C8843A] to-[#F5B461] text-[#24160C] font-bold shadow-sm'
            : 'text-[#EADFD0] hover:bg-white/10 hover:text-white'
        } ${level > 0 ? 'pl-8' : ''}`}
      >
        <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-[#24160C]' : 'text-[#E5C69A]'}`} />
        <span className="flex-1 truncate">{item.label}</span>
        {hasChildren && (
          <ChevronRight className={`w-4 h-4 text-[#E5C69A] transition-transform ${isActive ? 'rotate-90' : ''}`} />
        )}
      </button>
      {hasChildren && (
        <div className={`overflow-hidden transition-all duration-200 ${isActive ? 'max-h-40 opacity-100' : 'max-h-0 opacity-0'}`}>
          {item.children.map((child) => (
            <NavItem key={child.id} item={child} level={level + 1} onClick={onClick} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function SidebarNav({ activeNav, setActiveNav }) {
  const handleNavClick = (id) => {
    setActiveNav(id);
  };

  return (
    <aside className="fixed left-0 top-0 h-screen w-[215px] bg-gradient-to-b from-[#1E1209] via-[#2C1B0E] to-[#442A15] border-r border-[#5E3B1E]/50 flex flex-col z-40">
      <div className="p-4 border-b border-[#5E3B1E]/50">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#8B5A2B] to-[#C8843A] flex items-center justify-center">
            <HeartPulse className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-white font-bold text-lg leading-tight">HEAL Clinic</h1>
            <p className="text-[#E5C69A] text-xs">Core</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Main navigation">
        {navItems.map((item) => (
          <NavItem
            key={item.id}
            item={{ ...item, active: item.id === activeNav }}
            onClick={handleNavClick}
          />
        ))}
      </nav>

      <div className="p-3 border-t border-[#5E3B1E]/50">
        <div className="relative aspect-square rounded-lg bg-gradient-to-br from-[#2C1B0E] to-[#1E1209] overflow-hidden">
          <Building2 className="absolute inset-0 w-full h-full text-[#5E3B1E] opacity-30" />
          <div className="absolute bottom-0 left-0 right-0 h-1/2 bg-gradient-to-t from-[#1E1209] to-transparent" />
          <div className="absolute bottom-2 left-2 right-2 flex gap-1">
            <div className="flex-1 h-6 bg-[#F5B461]/30 rounded" />
            <div className="flex-1 h-4 bg-[#8B5A2B]/30 rounded" />
            <div className="flex-1 h-8 bg-[#F5B461]/30 rounded" />
          </div>
        </div>
        <p className="text-center text-[#E5C69A] text-xs mt-2">Kunnamangalam Branch</p>
      </div>
    </aside>
  );
}