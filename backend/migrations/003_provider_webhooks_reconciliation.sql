BEGIN;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS provider_name TEXT NOT NULL DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS provider_reference TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS reconcile_after TIMESTAMPTZ;
UPDATE payments SET provider_name = 'unknown' WHERE provider_name = '';
UPDATE payments SET reconcile_after = created_at + interval '5 minutes'
  WHERE status IN ('PENDING','UNKNOWN') AND reconcile_after IS NULL;

CREATE INDEX IF NOT EXISTS payments_reconciliation_idx
  ON payments(reconcile_after, created_at)
  WHERE status IN ('PENDING','UNKNOWN') AND reconcile_after IS NOT NULL;

CREATE TABLE IF NOT EXISTS provider_events (
  id BIGSERIAL PRIMARY KEY,
  provider_name TEXT NOT NULL,
  provider_event_id TEXT NOT NULL,
  payment_id TEXT NOT NULL REFERENCES payments(id),
  payload_hash CHAR(64) NOT NULL,
  processed_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(provider_name, provider_event_id)
);
CREATE INDEX IF NOT EXISTS provider_events_payment_idx
  ON provider_events(payment_id, received_at DESC);

CREATE TABLE IF NOT EXISTS webhook_endpoints (
  id TEXT PRIMARY KEY,
  merchant_id UUID NOT NULL REFERENCES merchants(id),
  url TEXT NOT NULL,
  secret_encrypted BYTEA NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PAUSED','REVOKED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(merchant_id, url)
);
CREATE INDEX IF NOT EXISTS webhook_endpoints_active_idx
  ON webhook_endpoints(merchant_id, status);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY,
  endpoint_id TEXT NOT NULL REFERENCES webhook_endpoints(id),
  event_id TEXT NOT NULL REFERENCES outbox_events(id),
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PROCESSING','DELIVERED','FAILED')),
  attempts INTEGER NOT NULL DEFAULT 0,
  available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  lease_until TIMESTAMPTZ,
  last_status_code INTEGER,
  last_error TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  delivered_at TIMESTAMPTZ,
  UNIQUE(endpoint_id, event_id)
);
CREATE INDEX IF NOT EXISTS webhook_deliveries_due_idx
  ON webhook_deliveries(status, available_at, lease_until)
  WHERE status IN ('PENDING','PROCESSING');

COMMIT;
