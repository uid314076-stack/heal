import type { Branch, Session, StaffUser } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      auth?: {
        session: Session;
        staff: StaffUser;
        activeBranch: Branch;
      };
    }
  }
}

export {};
