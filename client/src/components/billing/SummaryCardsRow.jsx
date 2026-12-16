import React from 'react';
import { Wallet, Hourglass, Layers, Wallet as Wallet2, CheckCircle2, Users, UserPlus, RotateCcw, Stethoscope } from 'lucide-react';

const billingTiles = [
  {
    key: 'totalBilling',
    label: 'Total Billing',
    icon: Wallet,
    iconBg: 'bg-[#FAF4EA]',
    iconColor: 'text-[#8B5A2B]',
    borderColor: 'border-[#E9DFCE]',
    bgColor: 'bg-white',
    valueColor: 'text-[#24160C]',
    format: (v) => `\u20B9 ${v.toLocaleString('en-IN')}`,
  },
  {
    key: 'pendingCount',
    label: 'Pending',
    icon: Hourglass,
    iconBg: 'bg-[#FFF7ED]',
    iconColor: 'text-[#C8843A]',
    borderColor: 'border-[#FED7AA]',
    bgColor: 'bg-white',
    valueColor: 'text-[#C8843A]',
    format: (v) => String(v).padStart(2, '0'),
  },
  {
    key: 'partialCount',
    label: 'Partial',
    icon: Layers,
    iconBg: 'bg-[#FEF3C7]',
    iconColor: 'text-[#B45309]',
    borderColor: 'border-[#FDE68A]',
    bgColor: 'bg-white',
    valueColor: 'text-[#B45309]',
    format: (v) => String(v).padStart(2, '0'),
  },
  {
    key: 'outstandingAmount',
    label: 'Outstanding',
    icon: Wallet2,
    iconBg: 'bg-[#FEF2F2]',
    iconColor: 'text-[#DC2626]',
    borderColor: 'border-[#FECACA]',
    bgColor: 'bg-white',
    valueColor: 'text-[#DC2626]',
    format: (v) => `\u20B9 ${v.toLocaleString('en-IN')}`,
  },
  {
    key: 'completedCount',
    label: 'Checkout Completed',
    icon: CheckCircle2,
    iconBg: 'bg-[#F0FDF4]',
    iconColor: 'text-[#16A34A]',
    borderColor: 'border-[#BBF7D0]',
    bgColor: 'bg-white',
    valueColor: 'text-[#16A34A]',
    format: (v) => String(v),
    twoLine: true,
  },
];

const visitTiles = [
  {
    key: 'totalVisits',
    label: 'Total Visits',
    icon: Users,
    iconColor: 'text-[#8B5A2B]',
    bgColor: 'bg-[#FAF4EA]',
    borderColor: 'border-[#E9DFCE]',
    valueColor: 'text-[#24160C]',
  },
  {
    key: 'newVisits',
    label: 'New Visits',
    icon: UserPlus,
    iconColor: 'text-[#16A34A]',
    bgColor: 'bg-[#F0FDF4]',
    borderColor: 'border-[#BBF7D0]',
    valueColor: 'text-[#16A34A]',
  },
  {
    key: 'revisits',
    label: 'Revisits',
    icon: RotateCcw,
    iconColor: 'text-[#8B5A2B]',
    bgColor: 'bg-[#FAF4EA]',
    borderColor: 'border-[#E9DFCE]',
    valueColor: 'text-[#8B5A2B]',
    format: (v) => String(v).padStart(2, '0'),
  },
  {
    key: 'servicesDone',
    label: 'Services Done',
    icon: Stethoscope,
    iconColor: 'text-[#0D9488]',
    bgColor: 'bg-[#F0FDFA]',
    borderColor: 'border-[#99F6E4]',
    valueColor: 'text-[#0D9488]',
  },
];

function KpiTile({ tile, value, isActive, onClick }) {
  const Icon = tile.icon;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex items-center gap-2.5 p-2.5 rounded-[6px] border transition-all tabular-nums ${
        tile.bgColor
      } ${tile.borderColor} ${
        onClick
          ? 'cursor-pointer hover:brightness-[0.99] hover:border-[#F5B461] focus:outline-none focus:ring-2 focus:ring-[#F5B461]'
          : ''
      } ${isActive ? 'ring-2 ring-offset-2 ring-[#F5B461]' : ''}`}
      aria-label={`${tile.label}: ${tile.format ? tile.format(value) : value}`}
      aria-pressed={isActive}
    >
      <div className={`w-[32px] h-[32px] rounded-[6px] flex items-center justify-center shrink-0 ${tile.iconBg}`}>
        <Icon className={`w-5 h-5 ${tile.iconColor}`} aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0 text-left">
        <p className="text-[10.5px] font-medium text-[#7A5C43] leading-tight truncate">
          {tile.twoLine ? tile.label.split(' ')[0] : tile.label}
        </p>
        {tile.twoLine && (
          <p className="text-[10.5px] font-medium text-[#7A5C43] leading-tight truncate">
            {tile.label.split(' ').slice(1).join(' ')}
          </p>
        )}
        <p className={`text-[14px] font-extrabold leading-none ${tile.valueColor} tabular-nums`}>
          {tile.format ? tile.format(value) : value}
        </p>
      </div>
    </button>
  );
}

function SummaryCard({ title, icon: Icon, tiles, metrics, activeFilters, onFilterClick }) {
  return (
    <div className="bg-white rounded-[8px] border border-[#E9DFCE] shadow-[0_1px_2px_rgba(139,90,43,0.04)] p-2.5 flex flex-col h-full">
      <div className="flex items-center gap-2 mb-2">
        <Icon className="w-5 h-5 text-[#8B5A2B]" aria-hidden="true" />
        <h2 className="text-[13px] font-bold text-[#24160C]">{title}</h2>
      </div>
      <div className="flex gap-2 flex-1 overflow-x-auto pb-1">
        {tiles.map((tile) => (
          <KpiTile
            key={tile.key}
            tile={tile}
            value={metrics[tile.key]}
            isActive={activeFilters?.includes(tile.key)}
            onClick={() => onFilterClick?.(tile.key)}
          />
        ))}
      </div>
    </div>
  );
}

export default function SummaryCardsRow({
  billingMetrics,
  visitMetrics,
  activeFilters = [],
  onFilterClick,
}) {
  return (
    <section className="grid grid-cols-1 xl:grid-cols-12 gap-3" aria-label="Billing and visit summary">
      <SummaryCard
        title="Billing Summary (Today)"
        icon={Wallet}
        tiles={billingTiles}
        metrics={billingMetrics}
        activeFilters={activeFilters}
        onFilterClick={onFilterClick}
        className="xl:col-span-7"
      />
      <SummaryCard
        title="Today\u2019s Visit &amp; Service Summary (Non-Financial)"
        icon={Users}
        tiles={visitTiles}
        metrics={visitMetrics}
        activeFilters={activeFilters}
        onFilterClick={onFilterClick}
        className="xl:col-span-5"
      />
    </section>
  );
}