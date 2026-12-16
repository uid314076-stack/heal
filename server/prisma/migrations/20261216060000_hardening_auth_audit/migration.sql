-- Hardening: login rate limiting / lockout fields on StaffUser.
ALTER TABLE "StaffUser" ADD COLUMN "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "StaffUser" ADD COLUMN "lockedUntil" TIMESTAMP(3);
ALTER TABLE "StaffUser" ADD COLUMN "lastFailedLoginAt" TIMESTAMP(3);

-- Database trigger: block any UPDATE or DELETE on the append-only AuditLog table.
CREATE OR REPLACE FUNCTION block_audit_log_mutation()
RETURNS event_trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only: UPDATE and DELETE are not permitted.';
END;
$$;

-- We cannot use an event trigger for table-level DML; use a row-level trigger instead.
CREATE OR REPLACE FUNCTION block_audit_log_dml()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only: UPDATE and DELETE are not permitted.';
END;
$$;

CREATE TRIGGER audit_log_no_update
  BEFORE UPDATE ON "AuditLog"
  FOR EACH ROW
  EXECUTE FUNCTION block_audit_log_dml();

CREATE TRIGGER audit_log_no_delete
  BEFORE DELETE ON "AuditLog"
  FOR EACH ROW
  EXECUTE FUNCTION block_audit_log_dml();
