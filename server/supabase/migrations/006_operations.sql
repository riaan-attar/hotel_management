-- ============================================================
-- 006_operations.sql
-- Housekeeping, maintenance, shift notes, VIP guests,
-- check-out automation.
-- ============================================================

-- ENUM-LIKE CHECKS use TEXT + CHECK so they are easy to extend.

-- TABLE: housekeeping_tasks
CREATE TABLE IF NOT EXISTS housekeeping_tasks (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id      UUID NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  room_id       UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  assigned_to   UUID REFERENCES staff(id) ON DELETE SET NULL,
  task_type     TEXT NOT NULL DEFAULT 'cleaning'
                CHECK (task_type IN ('cleaning','turndown','deep_clean','inspection','laundry','other')),
  status        TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','in_progress','done','verified','cancelled')),
  priority      TEXT NOT NULL DEFAULT 'normal'
                CHECK (priority IN ('low','normal','high','urgent')),
  notes         TEXT,
  due_at        TIMESTAMPTZ,
  started_at    TIMESTAMPTZ,
  completed_at  TIMESTAMPTZ,
  created_by    UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hk_tasks_hotel_id ON housekeeping_tasks(hotel_id);
CREATE INDEX IF NOT EXISTS idx_hk_tasks_room_id ON housekeeping_tasks(room_id);
CREATE INDEX IF NOT EXISTS idx_hk_tasks_status ON housekeeping_tasks(status);
CREATE INDEX IF NOT EXISTS idx_hk_tasks_assigned_to ON housekeeping_tasks(assigned_to);

DROP TRIGGER IF EXISTS housekeeping_tasks_updated_at ON housekeeping_tasks;
CREATE TRIGGER housekeeping_tasks_updated_at
  BEFORE UPDATE ON housekeeping_tasks
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- TABLE: maintenance_requests
CREATE TABLE IF NOT EXISTS maintenance_requests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id      UUID NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  room_id       UUID REFERENCES rooms(id) ON DELETE SET NULL,
  title         TEXT NOT NULL,
  description   TEXT,
  category      TEXT NOT NULL DEFAULT 'general'
                CHECK (category IN ('general','plumbing','electrical','hvac','furniture','appliance','safety','other')),
  priority      TEXT NOT NULL DEFAULT 'medium'
                CHECK (priority IN ('low','medium','high','urgent')),
  status        TEXT NOT NULL DEFAULT 'open'
                CHECK (status IN ('open','in_progress','resolved','closed')),
  blocks_room   BOOLEAN NOT NULL DEFAULT false,
  assigned_to   UUID REFERENCES staff(id) ON DELETE SET NULL,
  reported_by   UUID REFERENCES profiles(id) ON DELETE SET NULL,
  cost          NUMERIC(10, 2),
  resolved_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_maint_hotel_id ON maintenance_requests(hotel_id);
CREATE INDEX IF NOT EXISTS idx_maint_room_id ON maintenance_requests(room_id);
CREATE INDEX IF NOT EXISTS idx_maint_status ON maintenance_requests(status);

DROP TRIGGER IF EXISTS maintenance_requests_updated_at ON maintenance_requests;
CREATE TRIGGER maintenance_requests_updated_at
  BEFORE UPDATE ON maintenance_requests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- TABLE: shift_notes (front desk handover log)
CREATE TABLE IF NOT EXISTS shift_notes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id    UUID NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  author_id   UUID REFERENCES profiles(id) ON DELETE SET NULL,
  body        TEXT NOT NULL,
  is_pinned   BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shift_notes_hotel_id ON shift_notes(hotel_id);
CREATE INDEX IF NOT EXISTS idx_shift_notes_created_at ON shift_notes(created_at DESC);

-- GUESTS: VIP flag
ALTER TABLE guests ADD COLUMN IF NOT EXISTS is_vip BOOLEAN NOT NULL DEFAULT false;

-- RLS
ALTER TABLE housekeeping_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE maintenance_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE shift_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hk_tasks_select" ON housekeeping_tasks;
CREATE POLICY "hk_tasks_select" ON housekeeping_tasks
  FOR SELECT USING (hotel_id = get_my_hotel_id());
DROP POLICY IF EXISTS "hk_tasks_insert" ON housekeeping_tasks;
CREATE POLICY "hk_tasks_insert" ON housekeeping_tasks
  FOR INSERT WITH CHECK (
    hotel_id = get_my_hotel_id()
    AND get_my_role() IN ('admin','manager','receptionist','housekeeping')
  );
DROP POLICY IF EXISTS "hk_tasks_update" ON housekeeping_tasks;
CREATE POLICY "hk_tasks_update" ON housekeeping_tasks
  FOR UPDATE USING (
    hotel_id = get_my_hotel_id()
    AND get_my_role() IN ('admin','manager','receptionist','housekeeping')
  );
DROP POLICY IF EXISTS "hk_tasks_delete" ON housekeeping_tasks;
CREATE POLICY "hk_tasks_delete" ON housekeeping_tasks
  FOR DELETE USING (hotel_id = get_my_hotel_id() AND is_admin_or_manager());

DROP POLICY IF EXISTS "maint_select" ON maintenance_requests;
CREATE POLICY "maint_select" ON maintenance_requests
  FOR SELECT USING (hotel_id = get_my_hotel_id());
DROP POLICY IF EXISTS "maint_insert" ON maintenance_requests;
CREATE POLICY "maint_insert" ON maintenance_requests
  FOR INSERT WITH CHECK (
    hotel_id = get_my_hotel_id()
    AND get_my_role() IN ('admin','manager','receptionist','housekeeping')
  );
DROP POLICY IF EXISTS "maint_update" ON maintenance_requests;
CREATE POLICY "maint_update" ON maintenance_requests
  FOR UPDATE USING (
    hotel_id = get_my_hotel_id()
    AND get_my_role() IN ('admin','manager','receptionist')
  );
DROP POLICY IF EXISTS "maint_delete" ON maintenance_requests;
CREATE POLICY "maint_delete" ON maintenance_requests
  FOR DELETE USING (hotel_id = get_my_hotel_id() AND is_admin_or_manager());

DROP POLICY IF EXISTS "shift_notes_select" ON shift_notes;
CREATE POLICY "shift_notes_select" ON shift_notes
  FOR SELECT USING (
    hotel_id = get_my_hotel_id()
    AND get_my_role() IN ('admin','manager','receptionist')
  );
DROP POLICY IF EXISTS "shift_notes_insert" ON shift_notes;
CREATE POLICY "shift_notes_insert" ON shift_notes
  FOR INSERT WITH CHECK (
    hotel_id = get_my_hotel_id()
    AND get_my_role() IN ('admin','manager','receptionist')
  );
DROP POLICY IF EXISTS "shift_notes_update" ON shift_notes;
CREATE POLICY "shift_notes_update" ON shift_notes
  FOR UPDATE USING (
    hotel_id = get_my_hotel_id()
    AND (author_id = auth.uid() OR is_admin_or_manager())
  );
DROP POLICY IF EXISTS "shift_notes_delete" ON shift_notes;
CREATE POLICY "shift_notes_delete" ON shift_notes
  FOR DELETE USING (
    hotel_id = get_my_hotel_id()
    AND (author_id = auth.uid() OR is_admin_or_manager())
  );

-- AUDIT TRIGGERS
DROP TRIGGER IF EXISTS audit_housekeeping_tasks ON housekeeping_tasks;
CREATE TRIGGER audit_housekeeping_tasks
  AFTER INSERT OR UPDATE OR DELETE ON housekeeping_tasks
  FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();

DROP TRIGGER IF EXISTS audit_maintenance_requests ON maintenance_requests;
CREATE TRIGGER audit_maintenance_requests
  AFTER INSERT OR UPDATE OR DELETE ON maintenance_requests
  FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();

-- REALTIME
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE housekeeping_tasks;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE maintenance_requests;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

-- AUTOMATION: check-out -> room 'cleaning' + housekeeping task
CREATE OR REPLACE FUNCTION on_booking_checked_out()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  IF NEW.status = 'checked_out' AND (OLD.status IS DISTINCT FROM 'checked_out') THEN
    UPDATE rooms SET status = 'cleaning'
      WHERE id = NEW.room_id AND status IN ('occupied','available');

    IF NOT EXISTS (
      SELECT 1 FROM housekeeping_tasks
      WHERE room_id = NEW.room_id AND status IN ('pending','in_progress')
    ) THEN
      INSERT INTO housekeeping_tasks (hotel_id, room_id, task_type, priority, notes)
      VALUES (NEW.hotel_id, NEW.room_id, 'cleaning', 'high',
              'Auto-created on check-out of booking ' || NEW.booking_number);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bookings_checked_out_housekeeping ON bookings;
CREATE TRIGGER bookings_checked_out_housekeeping
  AFTER UPDATE OF status ON bookings
  FOR EACH ROW EXECUTE FUNCTION on_booking_checked_out();

-- AUTOMATION: housekeeping task done -> room available (if it was cleaning)
CREATE OR REPLACE FUNCTION on_housekeeping_task_done()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  IF NEW.status IN ('done','verified') AND (OLD.status IS DISTINCT FROM NEW.status) THEN
    NEW.completed_at = COALESCE(NEW.completed_at, NOW());
    UPDATE rooms SET status = 'available'
      WHERE id = NEW.room_id AND status = 'cleaning'
        AND NOT EXISTS (
          SELECT 1 FROM housekeeping_tasks t
          WHERE t.room_id = NEW.room_id AND t.id <> NEW.id
            AND t.status IN ('pending','in_progress')
        );
  END IF;
  IF NEW.status = 'in_progress' AND OLD.status IS DISTINCT FROM 'in_progress' THEN
    NEW.started_at = COALESCE(NEW.started_at, NOW());
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS housekeeping_task_status_change ON housekeeping_tasks;
CREATE TRIGGER housekeeping_task_status_change
  BEFORE UPDATE OF status ON housekeeping_tasks
  FOR EACH ROW EXECUTE FUNCTION on_housekeeping_task_done();
