#!/usr/bin/env bash
# HEAL Clinic — Database Backup & Restore
#
# Usage:
#   ./db-backup.sh backup [output-file]    # Create a SQL dump of the database
#   ./db-backup.sh restore <input-file>    # Restore a SQL dump into the database
#
# Requires: pg_dump, pg_restore, psql (PostgreSQL client tools)
# Reads DATABASE_URL from .env at the repository root.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${REPO_DIR}/.env"

# Load .env if present
if [[ -f "${ENV_FILE}" ]]; then
  # shellcheck disable=SC2046
  export $(grep -v '^\s*#' "${ENV_FILE}" | grep -v '^\s*$' | xargs)
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is not set (check ${ENV_FILE})." >&2
  exit 1
fi

# Extract connection parameters from DATABASE_URL
# postgresql://user:password@host:port/db?schema=public
DB_USER=$(echo "${DATABASE_URL}" | sed -n 's/.*:\/\/\([^:]*\):.*/\1/p')
DB_PASSWORD=$(echo "${DATABASE_URL}" | sed -n 's/.*:\/\/[^:]*:\([^@]*\)@.*/\1/p')
DB_HOST=$(echo "${DATABASE_URL}" | sed -n 's/.*@\([^:]*\):.*/\1/p')
DB_PORT=$(echo "${DATABASE_URL}" | sed -n 's/.*:\([0-9]*\)\/.*/\1/p')
DB_NAME=$(echo "${DATABASE_URL}" | sed -n 's/.*\/\([^?]*\).*/\1/p')

export PGUSER="${DB_USER}"
export PGPASSWORD="${DB_PASSWORD}"
export PGHOST="${DB_HOST}"
export PGPORT="${DB_PORT}"
export PGDATABASE="${DB_NAME}"

TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
DEFAULT_BACKUP_FILE="${REPO_DIR}/db/heal-clinic-${TIMESTAMP}.sql"

cmd="${1:-}"

case "${cmd}" in
  backup)
    output="${2:-${DEFAULT_BACKUP_FILE}}"
    mkdir -p "$(dirname "${output}")"
    echo "Backing up database '${DB_NAME}' from ${DB_HOST}:${DB_PORT} -> ${output}"
    pg_dump --no-owner --no-privileges --verbose --file="${output}" "${DB_NAME}"
    echo ""
    echo "Backup complete: ${output}"
    ;;

  restore)
    input="${2:-}"
    if [[ -z "${input}" || ! -f "${input}" ]]; then
      echo "ERROR: Restore requires a valid input file." >&2
      echo "Usage: $0 restore <backup-file.sql>" >&2
      exit 1
    fi
    echo "WARNING: This will overwrite all data in database '${DB_NAME}'."
    read -r -p "Type 'yes' to confirm: " confirm
    if [[ "${confirm}" != "yes" ]]; then
      echo "Aborted."
      exit 0
    fi
    echo "Restoring '${input}' into database '${DB_NAME}'..."
    pg_restore --no-owner --no-privileges --verbose --clean --if-exists --dbname="${DB_NAME}" "${input}"
    echo ""
    echo "Restore complete."
    ;;

  *)
    echo "Usage: $0 {backup|restore} [file]"
    echo ""
    echo "  backup  [output-file]   Create a SQL dump (default: db/heal-clinic-<timestamp>.sql)"
    echo "  restore <input-file>    Restore a SQL dump into the database"
    exit 1
    ;;
esac
