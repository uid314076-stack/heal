import type { StaffUser } from '@prisma/client';
import { ROLE_POLICIES } from '../config/roles.js';
import { AppError } from '../lib/errors.js';

type BranchActor = Pick<
  StaffUser,
  'role' | 'defaultBranchId' | 'allBranchesAccess'
>;

/**
 * A staff member can always access their default branch. Other branches are
 * allowed only when the role's policy is all-branches and the staff account
 * has the allBranchesAccess flag.
 */
export function canAccessBranch(staff: BranchActor, branchId: string): boolean {
  if (staff.defaultBranchId === branchId) return true;
  const policy = ROLE_POLICIES[staff.role];
  return staff.allBranchesAccess && policy.branchScope === 'all_branches';
}

export function canSwitchBranch(staff: BranchActor): boolean {
  const policy = ROLE_POLICIES[staff.role];
  return (
    staff.allBranchesAccess &&
    policy.branchScope === 'all_branches' &&
    policy.canSwitchBranch
  );
}

export function assertBranchAccess(staff: BranchActor, branchId: string): void {
  if (!canAccessBranch(staff, branchId)) {
    throw new AppError(
      403,
      'BRANCH_FORBIDDEN',
      'You do not have access to this branch.',
    );
  }
}

/**
 * Standard branch filter for future business queries. Every branch-owned
 * record is read and written inside the session's active branch.
 */
export function activeBranchFilter(auth: {
  session: { activeBranchId: string };
}): { branchId: string } {
  return { branchId: auth.session.activeBranchId };
}
