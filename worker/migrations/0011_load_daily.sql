-- The Worker's own count of what it spent of Cloudflare's daily limits, by who
-- asked (src/load.ts): "on day D, callers of kind W made R requests, read N
-- rows and wrote M".
--
-- `who` is one of three words (cron, user, other), never an account: like the
-- usage counters, the table must never gain a column that names an account or
-- a device, so erasure and export have nothing to find here.
--
-- The natural key is the primary key of a WITHOUT ROWID table and all three
-- numbers sit on one row, so writing a tally down is one row write.
-- `flushes` is how often that happened today, which is the table's own cap.
CREATE TABLE load_daily (
  day TEXT NOT NULL,
  who TEXT NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0,
  rows_read INTEGER NOT NULL DEFAULT 0,
  rows_written INTEGER NOT NULL DEFAULT 0,
  flushes INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, who)
) WITHOUT ROWID;
