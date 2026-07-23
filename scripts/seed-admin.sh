#!/usr/bin/env bash
#
# seed-admin.sh — idempotent bootstrap of a demo administrator.
#
# What it does (safe to run multiple times):
#   1. Registers the admin via the gateway API (POST /api/auth/register).
#      auth-service answers 202 Accepted whether the account is new or already
#      exists (anti-enumeration), so re-runs are harmless.
#   2. Resolves the admin's userId. This id is the credential id and equals the
#      JWT `sub`; the profile is provisioned out-of-band by user-service from the
#      `auth.credential.registered` event (Hueco 1).
#   3. Bootstraps the `admin` role: ensures the role exists and is assigned to
#      the admin userId. Assigning roles through the API is admin-only (the
#      first-admin chicken-and-egg problem), so for THIS bootstrap only we write
#      directly into the `role` Postgres schema (role.roles + role.user_role_assignments).
#
# After running it, logging in as the admin yields a JWT with roles: ["admin"]
# (auth-service resolves roles from role-service at token issuance).
#
# Prerequisites: the stack is up (`docker compose up`) and reachable.
#
# Usage:
#   ./scripts/seed-admin.sh
# Configurable via env / .env: ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_ROLE,
# GATEWAY_URL, POSTGRES_USER, POSTGRES_DB.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

# Load .env (if present) without clobbering values already exported.
if [ -f "$ROOT_DIR/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$ROOT_DIR/.env"
  set +a
fi

ADMIN_EMAIL="${ADMIN_EMAIL:-admin@example.com}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-Admin123!}"
ADMIN_ROLE="${ADMIN_ROLE:-admin}"
GATEWAY_URL="${GATEWAY_URL:-http://localhost:8080}"
POSTGRES_USER="${POSTGRES_USER:-app}"
POSTGRES_DB="${POSTGRES_DB:-usersystem}"

# Email is stored normalized (lowercase) by the Email value object.
EMAIL_LC="$(printf '%s' "$ADMIN_EMAIL" | tr '[:upper:]' '[:lower:]')"

# SQL string-literal escaping (single quote -> two single quotes).
sql_escape() { printf "%s" "$1" | sed "s/'/''/g"; }
EMAIL_SQL="$(sql_escape "$EMAIL_LC")"
ROLE_SQL="$(sql_escape "$ADMIN_ROLE")"

psql_run() {
  docker compose exec -T postgres \
    psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"
}

echo "==> [1/3] Registering admin <$ADMIN_EMAIL> via $GATEWAY_URL ..."
REG_STATUS="$(curl -s -o /dev/null -w '%{http_code}' \
  -X POST "$GATEWAY_URL/api/auth/register" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}" || true)"
case "$REG_STATUS" in
  202) echo "    OK (HTTP 202 Accepted — new or already existing)";;
  *)   echo "    WARNING: unexpected HTTP $REG_STATUS (continuing; the account may already exist)";;
esac

echo "==> [2/3] Resolving admin userId from the auth schema ..."
USER_ID="$(psql_run -tAc \
  "SELECT id FROM auth.credentials WHERE email = '$EMAIL_SQL' LIMIT 1;" \
  | tr -d '[:space:]')"
if [ -z "$USER_ID" ]; then
  echo "ERROR: could not resolve the admin userId. Is auth-service up and the" >&2
  echo "       schema created (DB_SYNCHRONIZE=true)? Try again after startup." >&2
  exit 1
fi
echo "    userId = $USER_ID"

echo "==> [3/3] Bootstrapping the '$ADMIN_ROLE' role and assignment (role schema) ..."
psql_run <<SQL
-- Ensure the admin role exists (idempotent: unique name).
INSERT INTO role.roles (id, name, description, permissions, created_at, updated_at)
SELECT gen_random_uuid(), '$ROLE_SQL', 'Administrator role (bootstrap)', '', now(), now()
WHERE NOT EXISTS (SELECT 1 FROM role.roles WHERE name = '$ROLE_SQL');

-- Ensure the admin userId holds the role (idempotent: unique user_id/role_id).
INSERT INTO role.user_role_assignments (id, user_id, role_id, assigned_at)
SELECT gen_random_uuid(), '$USER_ID', r.id, now()
FROM role.roles r
WHERE r.name = '$ROLE_SQL'
  AND NOT EXISTS (
    SELECT 1 FROM role.user_role_assignments a
    WHERE a.user_id = '$USER_ID' AND a.role_id = r.id
  );
SQL

# Drop any stale cached role set for this user so the next login sees the role
# immediately (role-service caches the set with a short TTL). Best-effort.
docker compose exec -T redis redis-cli DEL "role:user-roles:$USER_ID" >/dev/null 2>&1 || true

echo "==> Done. Log in as <$ADMIN_EMAIL> and the JWT will include roles: [\"$ADMIN_ROLE\"]."
