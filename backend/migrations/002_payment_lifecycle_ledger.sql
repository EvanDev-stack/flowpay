BEGIN;

-- Payment lifecycle metadata and append-only transition history.
ALTER TABLE payments ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS payment_status_events (
  id BIGSERIAL PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES payments(id),
  merchant_id UUID NOT NULL REFERENCES merchants(id),
  from_status TEXT NOT NULL CHECK (from_status IN ('PENDING','SUCCEEDED','FAILED','CANCELLED','UNKNOWN')),
  to_status TEXT NOT NULL CHECK (to_status IN ('PENDING','SUCCEEDED','FAILED','CANCELLED','UNKNOWN')),
  reason TEXT NOT NULL DEFAULT '',
  request_id TEXT NOT NULL DEFAULT '',
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (from_status <> to_status)
);
CREATE INDEX IF NOT EXISTS payment_status_events_payment_idx
  ON payment_status_events(payment_id, occurred_at DESC);

CREATE OR REPLACE FUNCTION flowpay_enforce_payment_transition()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF NOT (
    (OLD.status = 'PENDING' AND NEW.status IN ('SUCCEEDED','FAILED','CANCELLED','UNKNOWN')) OR
    (OLD.status = 'UNKNOWN' AND NEW.status IN ('SUCCEEDED','FAILED','CANCELLED'))
  ) THEN
    RAISE EXCEPTION 'invalid payment status transition: % -> %', OLD.status, NEW.status
      USING ERRCODE = '23514';
  END IF;

  NEW.version := OLD.version + 1;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS payments_enforce_transition ON payments;
CREATE TRIGGER payments_enforce_transition
BEFORE UPDATE OF status ON payments
FOR EACH ROW EXECUTE FUNCTION flowpay_enforce_payment_transition();

CREATE OR REPLACE FUNCTION flowpay_record_payment_transition()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status <> OLD.status THEN
    INSERT INTO payment_status_events(payment_id,merchant_id,from_status,to_status,reason,request_id)
    VALUES (
      NEW.id,
      NEW.merchant_id,
      OLD.status,
      NEW.status,
      COALESCE(NULLIF(current_setting('flowpay.transition_reason', true), ''), ''),
      COALESCE(NULLIF(current_setting('flowpay.request_id', true), ''), '')
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS payments_record_transition ON payments;
CREATE TRIGGER payments_record_transition
AFTER UPDATE OF status ON payments
FOR EACH ROW EXECUTE FUNCTION flowpay_record_payment_transition();

CREATE OR REPLACE FUNCTION flowpay_reject_status_event_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'payment status history is append-only' USING ERRCODE = '55000';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS payment_status_events_immutable ON payment_status_events;
CREATE TRIGGER payment_status_events_immutable
BEFORE UPDATE OR DELETE ON payment_status_events
FOR EACH ROW EXECUTE FUNCTION flowpay_reject_status_event_mutation();

-- A journal can only be posted when exact debit and credit totals balance.
CREATE OR REPLACE FUNCTION flowpay_validate_ledger_entry()
RETURNS TRIGGER AS $$
DECLARE
  journal_currency CHAR(3);
  journal_status TEXT;
  account_currency CHAR(3);
BEGIN
  IF TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
    SELECT status INTO journal_status FROM ledger_journals WHERE id = OLD.journal_id;
    IF journal_status = 'POSTED' THEN
      RAISE EXCEPTION 'posted ledger entries are immutable' USING ERRCODE = '55000';
    END IF;
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
  END IF;

  SELECT currency, status INTO journal_currency, journal_status
    FROM ledger_journals WHERE id = NEW.journal_id;
  IF NOT FOUND OR journal_status <> 'DRAFT' THEN
    RAISE EXCEPTION 'ledger entries can only be added to a draft journal' USING ERRCODE = '23514';
  END IF;

  SELECT currency INTO account_currency FROM ledger_accounts WHERE id = NEW.account_id;
  IF NOT FOUND OR journal_currency <> NEW.currency OR account_currency <> NEW.currency THEN
    RAISE EXCEPTION 'ledger entry, account and journal currencies must match' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ledger_entries_validate ON ledger_entries;
CREATE TRIGGER ledger_entries_validate
BEFORE INSERT OR UPDATE OR DELETE ON ledger_entries
FOR EACH ROW EXECUTE FUNCTION flowpay_validate_ledger_entry();

CREATE OR REPLACE FUNCTION flowpay_protect_ledger_journal()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'POSTED' THEN
      RAISE EXCEPTION 'posted ledger journals are immutable' USING ERRCODE = '55000';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'POSTED' THEN
    RAISE EXCEPTION 'posted ledger journals are immutable' USING ERRCODE = '55000';
  END IF;
  IF NEW.id <> OLD.id OR NEW.reference_type <> OLD.reference_type OR
     NEW.reference_id <> OLD.reference_id OR NEW.currency <> OLD.currency OR
     NEW.created_at <> OLD.created_at OR NEW.status NOT IN ('DRAFT','POSTED') THEN
    RAISE EXCEPTION 'draft journal identity is immutable and only DRAFT -> POSTED is allowed' USING ERRCODE = '23514';
  END IF;
  IF OLD.status = 'DRAFT' AND NEW.status = 'DRAFT' THEN
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ledger_journals_protect ON ledger_journals;
CREATE TRIGGER ledger_journals_protect
BEFORE UPDATE OR DELETE ON ledger_journals
FOR EACH ROW EXECUTE FUNCTION flowpay_protect_ledger_journal();

CREATE OR REPLACE FUNCTION flowpay_assert_posted_journal_balanced()
RETURNS TRIGGER AS $$
DECLARE
  journal_key TEXT;
  journal_state TEXT;
  entry_count BIGINT;
  debit_total NUMERIC;
  credit_total NUMERIC;
BEGIN
  IF TG_TABLE_NAME = 'ledger_journals' THEN
    IF TG_OP = 'DELETE' THEN journal_key := OLD.id; ELSE journal_key := NEW.id; END IF;
  ELSE
    IF TG_OP = 'DELETE' THEN journal_key := OLD.journal_id; ELSE journal_key := NEW.journal_id; END IF;
  END IF;

  SELECT status INTO journal_state FROM ledger_journals WHERE id = journal_key;
  IF NOT FOUND OR journal_state <> 'POSTED' THEN
    RETURN NULL;
  END IF;

  SELECT COUNT(*),
         COALESCE(SUM(amount) FILTER (WHERE direction = 'DEBIT'), 0),
         COALESCE(SUM(amount) FILTER (WHERE direction = 'CREDIT'), 0)
    INTO entry_count, debit_total, credit_total
    FROM ledger_entries WHERE journal_id = journal_key;

  IF entry_count < 2 OR debit_total <= 0 OR debit_total <> credit_total THEN
    RAISE EXCEPTION 'posted ledger journal % is not balanced (debits %, credits %, entries %)',
      journal_key, debit_total, credit_total, entry_count
      USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ledger_journal_balance_check ON ledger_journals;
CREATE CONSTRAINT TRIGGER ledger_journal_balance_check
AFTER INSERT OR UPDATE ON ledger_journals
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION flowpay_assert_posted_journal_balanced();

DROP TRIGGER IF EXISTS ledger_entry_balance_check ON ledger_entries;
CREATE CONSTRAINT TRIGGER ledger_entry_balance_check
AFTER INSERT OR UPDATE OR DELETE ON ledger_entries
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION flowpay_assert_posted_journal_balanced();

COMMIT;
