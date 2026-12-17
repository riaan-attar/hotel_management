-- ============================================================
-- 005_public_booking.sql
-- Public booking site support: cottage content, overlap guard,
-- holds, anon-safe reads, and booking RPCs.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ---------- Cottage content ----------
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS price_override NUMERIC(10, 2);
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT true;

UPDATE rooms
SET slug = lower(regexp_replace(COALESCE(name, 'cottage-' || room_number), '[^a-zA-Z0-9]+', '-', 'g'))
WHERE slug IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_rooms_hotel_slug ON rooms(hotel_id, slug);

-- ---------- Bookings: holds + overlap guard ----------
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS hold_expires_at TIMESTAMPTZ;

ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_no_overlap;
ALTER TABLE bookings ADD CONSTRAINT bookings_no_overlap
  EXCLUDE USING gist (
    room_id WITH =,
    daterange(check_in_date, check_out_date, '[)') WITH &&
  ) WHERE (status IN ('pending', 'confirmed', 'checked_in'));

-- Cancel unpaid website holds that have expired.
CREATE OR REPLACE FUNCTION release_expired_holds()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE n integer;
BEGIN
  UPDATE bookings
  SET status = 'cancelled', notes = COALESCE(notes || E'\n', '') || 'Auto-cancelled: payment hold expired'
  WHERE status = 'pending'
    AND hold_expires_at IS NOT NULL
    AND hold_expires_at < NOW();
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION release_expired_holds() FROM PUBLIC, anon, authenticated;

-- ---------- Anon-safe read surface ----------
CREATE OR REPLACE VIEW public_hotel AS
SELECT h.id, h.name, h.slug, h.address, h.city, h.state, h.phone, h.email, h.check_in_time, h.check_out_time, h.currency,
  COALESCE((SELECT s.gst_rate FROM settings s WHERE s.hotel_id = h.id), 12) AS gst_rate
FROM hotels h WHERE h.is_active;

CREATE OR REPLACE VIEW public_cottages AS
SELECT
  r.id,
  r.hotel_id,
  r.slug,
  COALESCE(r.name, 'Cottage ' || r.room_number) AS name,
  r.description AS description,
  rt.name AS type_name,
  COALESCE(rt.description, '') AS type_description,
  COALESCE(r.price_override, rt.base_price) AS price_per_night,
  rt.max_occupancy,
  rt.amenities
FROM rooms r
JOIN room_types rt ON rt.id = r.room_type_id
WHERE r.is_active AND r.is_public AND rt.is_active
  AND r.status NOT IN ('maintenance', 'blocked');

GRANT SELECT ON public_hotel, public_cottages TO anon, authenticated;

-- ---------- Availability ----------
-- Returns dates (nights) that are already taken in [p_from, p_to).
CREATE OR REPLACE FUNCTION get_unavailable_dates(p_room_id UUID, p_from DATE, p_to DATE)
RETURNS TABLE (night DATE)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d::date
  FROM bookings b,
       LATERAL generate_series(b.check_in_date, b.check_out_date - 1, interval '1 day') d
  WHERE b.room_id = p_room_id
    AND b.status IN ('pending', 'confirmed', 'checked_in')
    AND (b.status <> 'pending' OR b.hold_expires_at IS NULL OR b.hold_expires_at > NOW())
    AND d::date >= p_from AND d::date < p_to;
$$;

-- Cottages free for the whole range (used by search).
CREATE OR REPLACE FUNCTION get_available_cottage_ids(p_hotel_id UUID, p_check_in DATE, p_check_out DATE, p_guests INT)
RETURNS TABLE (room_id UUID)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id FROM public_cottages c
  WHERE c.hotel_id = p_hotel_id
    AND c.max_occupancy >= p_guests
    AND NOT EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.room_id = c.id
        AND b.status IN ('pending', 'confirmed', 'checked_in')
        AND (b.status <> 'pending' OR b.hold_expires_at IS NULL OR b.hold_expires_at > NOW())
        AND daterange(b.check_in_date, b.check_out_date, '[)') && daterange(p_check_in, p_check_out, '[)')
    );
$$;

GRANT EXECUTE ON FUNCTION get_unavailable_dates(UUID, DATE, DATE) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_available_cottage_ids(UUID, DATE, DATE, INT) TO anon, authenticated;

-- ---------- Create a website booking ----------
-- Server-only: called by the Next.js API with the service role key.
-- Price is always computed here from the database.
CREATE OR REPLACE FUNCTION create_web_booking(
  p_hotel_id UUID,
  p_room_id UUID,
  p_check_in DATE,
  p_check_out DATE,
  p_adults INT,
  p_children INT,
  p_full_name TEXT,
  p_phone TEXT,
  p_email TEXT,
  p_special_requests TEXT
)
RETURNS TABLE (booking_id UUID, booking_number TEXT, invoice_id UUID, total_amount NUMERIC, hold_expires_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nights INT := p_check_out - p_check_in;
  v_rate NUMERIC(10, 2);
  v_max INT;
  v_guest UUID;
  v_booking UUID;
  v_invoice UUID;
  v_gst NUMERIC(5, 2);
  v_bprefix TEXT;
  v_iprefix TEXT;
  v_subtotal NUMERIC(10, 2);
  v_tax NUMERIC(10, 2);
  v_bnum TEXT;
  v_hold TIMESTAMPTZ := NOW() + interval '15 minutes';
BEGIN
  IF v_nights < 1 OR v_nights > 30 THEN RAISE EXCEPTION 'invalid_dates'; END IF;
  IF p_check_in < CURRENT_DATE THEN RAISE EXCEPTION 'invalid_dates'; END IF;
  IF p_adults < 1 THEN RAISE EXCEPTION 'invalid_guests'; END IF;

  PERFORM release_expired_holds();

  SELECT COALESCE(r.price_override, rt.base_price), rt.max_occupancy
    INTO v_rate, v_max
  FROM rooms r JOIN room_types rt ON rt.id = r.room_type_id
  WHERE r.id = p_room_id AND r.hotel_id = p_hotel_id
    AND r.is_active AND r.is_public AND rt.is_active;
  IF v_rate IS NULL THEN RAISE EXCEPTION 'cottage_not_found'; END IF;
  IF p_adults + p_children > v_max THEN RAISE EXCEPTION 'too_many_guests'; END IF;

  SELECT gst_rate, booking_prefix, invoice_prefix INTO v_gst, v_bprefix, v_iprefix
  FROM settings WHERE hotel_id = p_hotel_id;
  v_gst := COALESCE(v_gst, 12);
  v_bprefix := COALESCE(v_bprefix, 'BKG');
  v_iprefix := COALESCE(v_iprefix, 'INV');

  -- Reuse guest by phone, else create.
  SELECT id INTO v_guest FROM guests
  WHERE hotel_id = p_hotel_id AND phone = p_phone ORDER BY created_at LIMIT 1;
  IF v_guest IS NULL THEN
    INSERT INTO guests (hotel_id, full_name, phone, email)
    VALUES (p_hotel_id, p_full_name, p_phone, NULLIF(p_email, ''))
    RETURNING id INTO v_guest;
  END IF;

  v_bnum := v_bprefix || '-' || to_char(NOW(), 'YYMMDD') || '-' || upper(substr(encode(gen_random_bytes(3), 'hex'), 1, 5));

  BEGIN
    INSERT INTO bookings (
      hotel_id, booking_number, guest_id, room_id, check_in_date, check_out_date,
      num_adults, num_children, status, source, room_rate, total_nights,
      special_requests, hold_expires_at
    ) VALUES (
      p_hotel_id, v_bnum, v_guest, p_room_id, p_check_in, p_check_out,
      p_adults, p_children, 'pending', 'website', v_rate, v_nights,
      NULLIF(p_special_requests, ''), v_hold
    ) RETURNING id INTO v_booking;
  EXCEPTION WHEN exclusion_violation THEN
    RAISE EXCEPTION 'dates_unavailable';
  END;

  v_subtotal := v_rate * v_nights;
  v_tax := round(v_subtotal * v_gst / 100, 2);

  INSERT INTO invoices (
    hotel_id, booking_id, invoice_number, guest_id,
    subtotal, tax_amount, total_amount, payment_status, due_date
  ) VALUES (
    p_hotel_id, v_booking,
    v_iprefix || '-' || to_char(NOW(), 'YYMMDD') || '-' || upper(substr(encode(gen_random_bytes(3), 'hex'), 1, 5)),
    v_guest, v_subtotal, v_tax, v_subtotal + v_tax, 'pending', p_check_in
  ) RETURNING id INTO v_invoice;

  RETURN QUERY SELECT v_booking, v_bnum, v_invoice, v_subtotal + v_tax, v_hold;
END;
$$;

REVOKE ALL ON FUNCTION create_web_booking(UUID, UUID, DATE, DATE, INT, INT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- ---------- Record a captured payment (idempotent) ----------
-- Server-only: called by the webhook and the verify route.
CREATE OR REPLACE FUNCTION record_online_payment(
  p_invoice_id UUID,
  p_amount NUMERIC,
  p_order_id TEXT,
  p_payment_id TEXT,
  p_signature TEXT DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv invoices%ROWTYPE;
  v_paid NUMERIC(10, 2);
BEGIN
  SELECT * INTO v_inv FROM invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invoice_not_found'; END IF;

  IF EXISTS (SELECT 1 FROM payments WHERE razorpay_payment_id = p_payment_id) THEN
    RETURN;
  END IF;

  INSERT INTO payments (hotel_id, invoice_id, amount, payment_mode, razorpay_order_id, razorpay_payment_id, razorpay_signature)
  VALUES (v_inv.hotel_id, p_invoice_id, p_amount, 'razorpay', p_order_id, p_payment_id, p_signature);

  v_paid := v_inv.paid_amount + p_amount;
  UPDATE invoices
  SET paid_amount = v_paid,
      payment_status = CASE WHEN v_paid >= total_amount THEN 'paid'::payment_status ELSE 'partial'::payment_status END
  WHERE id = p_invoice_id;

  UPDATE bookings
  SET status = 'confirmed', hold_expires_at = NULL
  WHERE id = v_inv.booking_id AND status = 'pending';
END;
$$;

REVOKE ALL ON FUNCTION record_online_payment(UUID, NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- Run release_expired_holds() every minute with pg_cron if enabled:
--   select cron.schedule('release-holds', '* * * * *', 'select release_expired_holds()');
