-- Pengajuan WFH satu hari. Disetujui admin = langsung tercatat hadir (mode 'wfh').
ALTER TABLE presensi.absensi ADD COLUMN mode text NOT NULL DEFAULT 'wfo' CHECK (mode IN ('wfo', 'wfh'));

CREATE TABLE presensi.wfh (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES presensi.profiles(id) ON DELETE CASCADE,
  tanggal date NOT NULL,
  keterangan text NOT NULL,
  status_persetujuan text NOT NULL DEFAULT 'menunggu'
    CHECK (status_persetujuan IN ('menunggu', 'disetujui', 'ditolak')),
  disetujui_oleh uuid REFERENCES presensi.profiles(id),
  diproses_at timestamptz,
  alasan_penolakan text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status_persetujuan = 'menunggu' AND disetujui_oleh IS NULL AND diproses_at IS NULL)
    OR (status_persetujuan <> 'menunggu' AND disetujui_oleh IS NOT NULL AND diproses_at IS NOT NULL))
);
CREATE UNIQUE INDEX wfh_aktif ON presensi.wfh(user_id, tanggal)
  WHERE status_persetujuan IN ('menunggu', 'disetujui');
REVOKE ALL ON presensi.wfh FROM PUBLIC;

ALTER TABLE presensi.notifications DROP CONSTRAINT notifications_jenis_check;
ALTER TABLE presensi.notifications ADD CONSTRAINT notifications_jenis_check
  CHECK (jenis IN ('izin', 'susulan', 'pembatalan', 'wfh'));

CREATE OR REPLACE FUNCTION presensi.notify_request() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog AS $$
DECLARE request_kind text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status_persetujuan IS NOT DISTINCT FROM OLD.status_persetujuan THEN RETURN NEW; END IF;
  request_kind := CASE TG_TABLE_NAME WHEN 'izin' THEN 'izin'
    WHEN 'absen_susulan' THEN 'susulan' WHEN 'wfh' THEN 'wfh' ELSE 'pembatalan' END;
  IF NEW.status_persetujuan = 'menunggu' THEN
    INSERT INTO presensi.notifications(recipient_id, pengaju_id, jenis, request_id, status, created_at)
      SELECT p.id, NEW.user_id, request_kind, NEW.id, 'menunggu', NEW.created_at
      FROM presensi.profiles p JOIN presensi.users u ON u.id = p.id
      WHERE p.role = 'admin' AND u.active
      ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO presensi.notifications(recipient_id, pengaju_id, jenis, request_id, status, created_at)
      VALUES (NEW.user_id, NEW.user_id, request_kind, NEW.id, NEW.status_persetujuan,
        coalesce(NEW.diproses_at, clock_timestamp())) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER notify_wfh AFTER INSERT OR UPDATE OF status_persetujuan ON presensi.wfh
  FOR EACH ROW EXECUTE FUNCTION presensi.notify_request();

CREATE OR REPLACE FUNCTION presensi.notify_new_admin() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.role <> 'admin' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.role = 'admin' THEN RETURN NEW; END IF;
  INSERT INTO presensi.notifications(recipient_id, pengaju_id, jenis, request_id, status, created_at)
    SELECT NEW.id, user_id, 'izin', id, 'menunggu', created_at FROM presensi.izin WHERE status_persetujuan = 'menunggu'
    UNION ALL SELECT NEW.id, user_id, 'susulan', id, 'menunggu', created_at FROM presensi.absen_susulan WHERE status_persetujuan = 'menunggu'
    UNION ALL SELECT NEW.id, user_id, 'pembatalan', id, 'menunggu', created_at FROM presensi.pembatalan_pulang WHERE status_persetujuan = 'menunggu'
    UNION ALL SELECT NEW.id, user_id, 'wfh', id, 'menunggu', created_at FROM presensi.wfh WHERE status_persetujuan = 'menunggu'
    ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;

-- Migrasi dijalankan pemilik schema. Akun backend memperoleh hak yang sama seperti pada tabel izin.
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT grantee, privilege_type FROM information_schema.role_table_grants
    WHERE table_schema = 'presensi' AND table_name = 'izin' AND grantee NOT IN (current_user, 'PUBLIC') LOOP
    EXECUTE format('GRANT %s ON presensi.wfh TO %I', item.privilege_type, item.grantee);
  END LOOP;
END $$;
