# Billing & Payments UI: Current vs Target Design Comparison Plan

## Executive Summary

**Target Design** (from `client/guide.txt`): Modular 7-component architecture with pixel-perfect specs across 5 sections + Left Nav
**Current Implementation** (`client/src/pages/BillingPage.tsx`): Monolithic 732-line single component with 5 tabs

---

## Architecture Comparison

| Aspect | Target Design (guide.txt) | Current Implementation |
|--------|---------------------------|------------------------|
| **Component Structure** | 7 modular components + App.jsx orchestrator | 1 monolithic `BillingPage.tsx` |
| **State Management** | Lifted to App.jsx, passed via props | All local useState in BillingPage |
| **Data Source** | `mockBillingData.js` (8 patients) | `useClinic()` context + `useScopedData()` |
| **Layout** | Left Nav (215px) + Right Workspace (5 sections) | Full-width AppShell, no persistent left nav |
| **Responsive Grid** | 12-col grid (xl:grid-cols-12) with explicit spans | Ad-hoc flex/grid, no systematic grid |

---

## Section-by-Section Gap Analysis

### Section 1: Top Header Bar
| Feature | Target | Current | Gap |
|---------|--------|---------|-----|
| Left Nav integration | Yes (SidebarNav.jsx, 215px fixed) | ❌ No left nav | **Missing entirely** |
| Gradient header | `#0E2754` → `#173E80` (58px) | AppShell title/subtitle only | Different visual |
| Branch selector pill | `Kunnamangalam` dropdown with MapPin | ❌ Missing | **Missing** |
| Date/Time pill | `Wed, 03 Dec 2026 04:15 PM` with Calendar | ❌ Missing | **Missing** |
| Notification bell + red dot | Bell icon + red indicator | ❌ Missing | **Missing** |
| Help icon | HelpCircle | ❌ Missing | **Missing** |
| User avatar (R) | Sky-blue circle with "R" | ❌ Missing | **Missing** |

### Section 2: Summary KPI Cards Row
| Feature | Target | Current | Gap |
|---------|--------|---------|-----|
| Left card: Billing Summary (7/12 cols) | 5 tiles with semantic tints | 5 KPIs but different layout/colors | **Partial - visual mismatch** |
| Right card: Visit & Service Summary (5/12 cols) | 4 non-financial tiles | ❌ Missing entirely | **Missing** |
| Semantic tile tints | 9 distinct colors (indigo, amber, blue, rose, emerald, teal, etc.) | 5 basic colors | **Visual mismatch** |
| Tabular nums | Required for all numbers | ❌ Not used | **Missing** |
| Clickable filter tiles | KPI tiles act as quick filters | ❌ Not interactive | **Missing** |

### Section 3: Module Sub-Tabs & Filter Bar
| Feature | Target | Current | Gap |
|---------|--------|---------|-----|
| Tier 1: 5 sub-tabs + Dept Settings | Patient Checkout Queue (green), Transaction Register, Receipts & Invoices, Refunds & Adjustments, Payment History, Dept Settings dropdown | 5 tabs but different labels + no Dept Settings | **Partial - labels differ** |
| Tier 2: Filter bar | Department, Date, Status dropdowns + Search + Refresh | Status dropdown + Search only | **Missing Dept, Date, Refresh** |
| Search placeholder | "Search Patient (Name / OP ID / Visit ID / Token)" | "Search Name / OP ID / Token" | **Text mismatch** |

### Section 4: Patient Checkout Queue Data Table
| Feature | Target | Current | Gap |
|---------|--------|---------|-----|
| Columns | 16 columns (checkbox, #, token, patient, 6 dept charges, total, paid, balance, payment mode, status, action) | 14 columns (missing Reg, different dept grouping) | **Column mismatch** |
| Dept charge columns | Reg, Doctor, Lab, Proc, Nursing, Pharmacy (6 sub-cols) | Reg, Doctor, Lab, Proc, Nursing, Pharmacy (6 sub-cols) | ✅ Matches |
| Header | 2-tier: grouped "Department-wise Charges (₹)" + sub-row with icons | 2-tier but different styling | **Visual mismatch** |
| Row selection | Checkbox + mint-green highlight (#E3F5EA) | Click row + bg-emerald-50/70 | **Partial - no checkbox** |
| Status badges | Partial (amber), Paid (green), Pending (rose) - pill style | Same 3 statuses, similar colors | ✅ Close |
| Pagination | "Showing 1–5 of 8", < 1 2 >, Rows per page: 10 | Same elements | ✅ Close |
| Blank vs 0 rendering | Blank for unbilled depts, 0 for zero balance | Shows blank for null charges | ✅ Matches |

### Section 5: Patient Billing Details Workbench + Quick Actions
| Feature | Target | Current | Gap |
|---------|--------|---------|-----|
| Layout | 3-col drawer (Profile 3/12, Charges 6/12, Payment 3/12) + Quick Actions 2/12 | 3-col but different spans (xl:col-span-3, 5, 4) + Quick Actions in same col | **Layout mismatch** |
| Patient Profile Card | Avatar (54×58), 4 metadata rows, Visit Status pill, View History btn | Similar but smaller avatar, different metadata | **Visual mismatch** |
| Bill & Charges sub-tabs | Bill & Charges, Payment History, Dept Status, Notes & Remarks | Charges, History, Dept Status | **Missing Notes & Remarks** |
| Line items table | 4 cols (Dept/Service, Details, Amount, Open & Edit >) | Similar but different action text | **Partial** |
| Payment Collection | 2×2 grid (Cash, UPI, Card, Credit/Due) + Balance summary | Same 4 inputs + summary | ✅ Close |
| CTA Button | "Collect Payment & Complete Checkout" (emerald gradient) | Same text, solid color | **Visual mismatch** |
| Quick Actions | Vertical stack: + New Bill, Accept Payment, Print Receipt, View Reports | Same 4 actions | ✅ Matches |

---

## Data Model Differences

| Entity | Target (mockBillingData.js) | Current (clinic types) |
|--------|----------------------------|------------------------|
| Patient | `id, token, name, opId, visitId, age, sex, genderFull, phone, avatar, visitType, consultedDoctor, departments[], visitStatus, visitDate, charges{reg,doctor,lab,proc,nursing,pharmacy}, lineItems[], totalBill, paid, balance, paymentMode, status` | `Patient` + `Visit` + `Invoice` + `InvoiceItem` + `PaymentTransaction` (normalized) |
| Invoice totals | Pre-computed per patient | Computed via `computeInvoiceTotals()` |
| Departments | 6 fixed (Reg, Doctor, Lab, Proc, Nursing, Pharmacy) | 7 `BillingDept` enum (adds 'registration') |
| Status values | `Pending`, `Partial`, `Paid` | Same |

---

## Implementation Tasks (Priority Order)

### Phase 1: Structural Refactor (High Priority) ✅ **COMPLETED**
1. **Create component directory structure**: ✅
   ```
   client/src/components/billing/
   ├── SidebarNav.jsx
   ├── TopHeaderBar.jsx
   ├── SummaryCardsRow.jsx
   ├── SubNavAndFilters.jsx
   ├── PatientCheckoutTable.jsx
   ├── PatientBillingDrawer.jsx
   └── QuickActionsPanel.jsx
   ```

2. **Extract mock data** → `client/src/data/mockBillingData.ts` ✅

3. **Create new `BillingPageV2.jsx`** as App.jsx-style orchestrator lifting all state ✅

4. **Create data adapter** → `client/src/lib/billingViewAdapter.ts` ✅

### Phase 2: Section 1 - Left Nav + Header (High Priority) ✅ **COMPLETED**
4. Build `SidebarNav.jsx` with 18 nav items, active state, clinic illustration ✅
5. Build `TopHeaderBar.jsx` with gradient, branch selector, date/time, bell, help, avatar ✅
6. Integrate into new page layout (Left Nav + Right Workspace) ✅

### Phase 3: Section 2 - KPI Cards (Medium Priority) ✅ **COMPLETED**
7. Build `SummaryCardsRow.jsx` with two cards (7/12 + 5/12 split) ✅
8. Implement 9 semantic tile tints with exact colors from guide ✅
9. Add tabular-nums, clickable filter behavior ✅

### Phase 4: Section 3 - Sub-Nav & Filters (Medium Priority) ✅ **COMPLETED**
10. Build `SubNavAndFilters.jsx` with Tier 1 (5 tabs + Dept Settings) + Tier 2 (Dept, Date, Status, Search, Refresh) ✅
11. Wire filter state to table ✅

### Phase 5: Section 4 - Checkout Table (High Priority) ✅ **COMPLETED**
12. Build `PatientCheckoutTable.jsx` with 16 columns, 2-tier header, row selection, pagination ✅
13. Match exact column widths, blank-vs-zero rendering, status badges ✅

### Phase 6: Section 5 - Billing Drawer + Quick Actions (High Priority) ✅ **COMPLETED**
14. Build `PatientBillingDrawer.jsx` with 3-col layout, sub-tabs, line items, payment collection ✅
15. Build `QuickActionsPanel.jsx` vertical stack ✅
16. Wire payment collection → table + KPI updates ✅

### Phase 7: Polish & Integration (Medium Priority)
17. Responsive breakpoints (xl:grid-cols-12, stacking <1280px)
18. Accessibility (ARIA, keyboard nav, focus rings)
19. Toast notifications, loading states
20. Replace old `BillingPage.tsx` with new modular version

---

## Open Questions for User

1. **Data Source**: **DECIDED** → Adapter approach: consume `useClinic()` + `useScopedData()` + `billingUtils.computeInvoiceTotals()`, map to flat UI view-model. Mock data kept as dev/empty fallback only.

2. **Left Nav**: The current app has `AppShell` with its own navigation. Should `SidebarNav` replace it on billing page only, or integrate with existing shell?

3. **Branch/Date Context**: Target design has branch selector + date pill in header. Current app uses `useScopedData()` for branch-scoped invoices. How to reconcile?

4. **Payment Methods**: Target has Cash/UPI/Card/Credit/Due. Current has same 4. Confirm no additional methods needed.

5. **Refunds Tab**: Target has "Payment History" tab; current has "Refunds & Adjustments". Which to keep? (Target adds Payment History, keeps Refunds separate in Tier 1)

6. **Department Settings**: Target has dropdown in Tier 1. Current has no equivalent. What should it contain?

7. **Migration Strategy**: Replace `BillingPage.tsx` entirely, or run both side-by-side behind a feature flag?

---

## Validation Checklist (Per Section)

- [x] Section 1: Left nav renders, header gradient matches, all 5 right controls work
- [x] Section 2: 9 KPI tiles with correct tints, tabular nums, click filters table
- [x] Section 3: 5 tabs + Dept Settings, 4 filters + search + refresh, pagination resets
- [x] Section 4: 16 cols, 2-tier header, row selection syncs drawer, pagination works
- [x] Section 5: 3-col drawer, 4 sub-tabs, 3 line items, 4 payment inputs, CTA updates all sections
- [ ] Responsive: Stacks correctly <1280px, no horizontal overflow
- [ ] Accessibility: All interactive elements keyboard accessible, ARIA labels present