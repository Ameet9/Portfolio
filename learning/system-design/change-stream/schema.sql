-- ChangeStream: trigger-based change data capture (CDC) into an append-only log.
CREATE TABLE IF NOT EXISTS products (
  id          bigserial PRIMARY KEY,
  name        text   NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  price_cents integer NOT NULL CHECK (price_cents >= 0)
);

CREATE TABLE IF NOT EXISTS change_log (
  seq        bigserial PRIMARY KEY,                   -- consumer cursor
  table_name text   NOT NULL,
  op         char(1) NOT NULL CHECK (op IN ('I','U','D')),
  row_id     bigint NOT NULL,
  payload    jsonb  NOT NULL,                         -- NEW row (I/U) or OLD row (D)
  txid       bigint NOT NULL,                         -- writer's transaction id, used to avoid skipping uncommitted gaps
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION capture_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE tx bigint := pg_current_xact_id()::text::bigint;
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO change_log (table_name, op, row_id, payload, txid) VALUES (TG_TABLE_NAME, 'D', OLD.id, to_jsonb(OLD), tx);
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO change_log (table_name, op, row_id, payload, txid) VALUES (TG_TABLE_NAME, 'U', NEW.id, to_jsonb(NEW), tx);
    RETURN NEW;
  ELSE
    INSERT INTO change_log (table_name, op, row_id, payload, txid) VALUES (TG_TABLE_NAME, 'I', NEW.id, to_jsonb(NEW), tx);
    RETURN NEW;
  END IF;
END $$;

DROP TRIGGER IF EXISTS products_capture ON products;
CREATE TRIGGER products_capture AFTER INSERT OR UPDATE OR DELETE ON products
  FOR EACH ROW EXECUTE FUNCTION capture_change();
