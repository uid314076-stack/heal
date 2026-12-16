import React, { useState, useRef, useEffect } from 'react';
import { MapPin, Calendar, Bell, HelpCircle, ChevronDown } from 'lucide-react';

export default function TopHeaderBar({
  branch,
  branches,
  onBranchChange,
  dateTimeLabel,
  hasUnreadNotifications,
  onNotificationClick,
  onHelpClick,
  userInitial,
  onProfileClick,
}) {
  const [branchOpen, setBranchOpen] = useState(false);
  const branchRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (branchRef.current && !branchRef.current.contains(event.target)) {
        setBranchOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="h-[58px] bg-gradient-to-r from-[#5A3718] via-[#754922] to-[#8B5A2B] border-b border-[#5E3B1E]/50 px-4 flex items-center justify-between shrink-0">
      <div className="flex-1 min-w-0 flex flex-col justify-center gap-0.5">
        <h1 className="text-white font-bold text-[17.5px] leading-tight truncate whitespace-nowrap">
          Billing &amp; Payments \u2013 Patient Checkout &amp; Transaction Management
        </h1>
        <p className="text-[#F5E6D3] font-normal text-[11px] leading-tight">
          Unified Billing | Department-wise Charges | Collect Payments | Complete Checkout
        </p>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <div ref={branchRef} className="relative">
          <button
            onClick={() => setBranchOpen(!branchOpen)}
            className="flex items-center gap-2 h-[32px] px-3 bg-white/10 border border-white/20 rounded-[5px] cursor-pointer transition"
            aria-haspopup="listbox"
            aria-expanded={branchOpen}
          >
            <MapPin className="w-4 h-4 text-[#F5B461]" aria-hidden="true" />
            <span className="text-[#F5E6D3] text-[12px] font-medium">Branch:</span>
            <span className="text-white text-[12px] font-semibold">{branch}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#F5E6D3]" aria-hidden="true" />
          </button>
          {branchOpen && (
            <ul
              className="absolute right-0 mt-1 min-w-[180px] bg-white border border-[#E9DFCE] rounded-[6px] shadow-lg z-50 py-1"
              role="listbox"
            >
              {branches.map((b) => (
                <li key={b} role="option" aria-selected={b === branch}>
                  <button
                    onClick={() => {
                      onBranchChange(b);
                      setBranchOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-[12px] font-medium ${
                      b === branch
                        ? 'bg-gradient-to-r from-[#C8843A] to-[#F5B461] text-[#24160C] font-bold'
                        : 'text-[#2A1D13] hover:bg-[#FAF4EA]'
                    }`}
                  >
                    {b}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center gap-2 h-[32px] px-3 bg-white/10 border border-white/20 rounded-[5px]">
          <Calendar className="w-4 h-4 text-[#F5B461]" aria-hidden="true" />
          <span className="text-white text-[12px] font-medium">{dateTimeLabel}</span>
        </div>

        <button
          onClick={onNotificationClick}
          className="relative p-2 text-white hover:bg-white/10 rounded-full transition"
          aria-label={hasUnreadNotifications ? 'Notifications, unread alerts available' : 'Notifications'}
        >
          <Bell className="w-5 h-5" aria-hidden="true" />
          {hasUnreadNotifications && (
            <span className="absolute top-1 right-1 w-[7px] h-[7px] bg-[#F5B461] rounded-full ring-2 ring-[#5A3718]" aria-hidden="true" />
          )}
        </button>

        <button
          onClick={onHelpClick}
          className="p-2 text-white hover:bg-white/10 rounded-full transition"
          aria-label="Billing and checkout help"
        >
          <HelpCircle className="w-5 h-5" aria-hidden="true" />
        </button>

        <button
          onClick={onProfileClick}
          className="w-7 h-7 rounded-full bg-gradient-to-br from-[#8B5A2B] to-[#C8843A] flex items-center justify-center ring-2 ring-white/30 transition hover:scale-[1.02]"
          aria-label={`User profile ${userInitial}`}
        >
          <span className="text-[#24160C] font-bold text-[12.5px]">{userInitial}</span>
        </button>
      </div>
    </header>
  );
}