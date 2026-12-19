-- ==============================================================================
-- MALIK DAIRY — TRANSACTIONAL FUNCTIONS, TRIGGERS, REALTIME & SEED DATA
-- Migration: 202612160003_functions_and_triggers.sql
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. GENERIC UPDATED_AT TRIGGER
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_addresses_updated BEFORE UPDATE ON public.user_addresses FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_products_updated BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_inventory_updated BEFORE UPDATE ON public.inventory FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_orders_updated BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_payments_updated BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_refunds_updated BEFORE UPDATE ON public.refunds FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_partners_updated BEFORE UPDATE ON public.delivery_partners FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_assignments_updated BEFORE UPDATE ON public.delivery_assignments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 2. AUTOMATIC PRICE HISTORY LOGGING
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.track_product_price_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.current_price_per_unit IS DISTINCT FROM NEW.current_price_per_unit THEN
    INSERT INTO public.product_price_history (product_id, old_price, new_price, changed_by)
    VALUES (NEW.id, OLD.current_price_per_unit, NEW.current_price_per_unit, auth.uid());
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_product_price_history
  AFTER UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.track_product_price_change();

-- ------------------------------------------------------------------------------
-- 3. TRANSACTION-SAFE ORDER CREATION RPC
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_order_tx(
  p_product_id UUID,
  p_quantity_ml INTEGER,
  p_delivery_method TEXT,
  p_delivery_slot_id UUID,
  p_scheduled_date DATE,
  p_address_id UUID,
  p_payment_method TEXT,
  p_offer_id UUID DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer_id UUID := auth.uid();
  v_existing_order RECORD;
  v_product RECORD;
  v_address RECORD;
  v_address_snapshot JSONB := NULL;
  v_inventory RECORD;
  v_subtotal NUMERIC(10, 2);
  v_delivery_charge NUMERIC(10, 2) := 0;
  v_discount NUMERIC(10, 2) := 0;
  v_total NUMERIC(10, 2);
  v_offer RECORD;
  v_setting_delivery JSONB;
  v_free_above NUMERIC(10, 2) := 0;
  v_base_charge NUMERIC(10, 2) := 0;
  v_order_id UUID;
  v_order_number TEXT;
  v_payment_id UUID;
  v_qty_label TEXT;
  v_admin RECORD;
  v_customer_name TEXT;
BEGIN
  IF v_customer_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: authentication required';
  END IF;

  -- Idempotency check
  IF p_idempotency_key IS NOT NULL THEN
    SELECT o.id, o.order_number, o.total_amount, o.payment_method, o.payment_status, o.order_status
    INTO v_existing_order
    FROM public.orders o
    WHERE o.idempotency_key = p_idempotency_key AND o.customer_id = v_customer_id;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'order_id', v_existing_order.id,
        'order_number', v_existing_order.order_number,
        'total_amount', v_existing_order.total_amount,
        'idempotent_replay', TRUE
      );
    END IF;
  END IF;

  -- Validate customer profile is active
  SELECT full_name INTO v_customer_name FROM public.profiles WHERE id = v_customer_id AND is_active = TRUE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer account is inactive or missing';
  END IF;

  -- Validate product & active price from DB
  SELECT * INTO v_product FROM public.products WHERE id = p_product_id AND is_active = TRUE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product is unavailable';
  END IF;

  IF NOT (p_quantity_ml = ANY(v_product.available_quantities_ml)) THEN
    RAISE EXCEPTION 'Selected quantity (% ml) is not available for this product', p_quantity_ml;
  END IF;

  -- Validate delivery method & address
  IF p_delivery_method = 'home_delivery' THEN
    IF p_address_id IS NULL THEN
      RAISE EXCEPTION 'Delivery address is required for home delivery';
    END IF;
    SELECT * INTO v_address FROM public.user_addresses WHERE id = p_address_id AND user_id = v_customer_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Invalid delivery address';
    END IF;
    v_address_snapshot := jsonb_build_object(
      'label', v_address.label,
      'house_number', v_address.house_number,
      'street', v_address.street,
      'area_locality', v_address.area_locality,
      'landmark', v_address.landmark,
      'pincode', v_address.pincode,
      'additional_info', v_address.additional_info,
      'latitude', v_address.latitude,
      'longitude', v_address.longitude
    );
  ELSIF p_delivery_method <> 'self_pickup' THEN
    RAISE EXCEPTION 'Invalid delivery method';
  END IF;

  -- Validate payment method
  IF p_payment_method NOT IN ('online', 'cash') THEN
    RAISE EXCEPTION 'Invalid payment method';
  END IF;

  -- Lock today's inventory row if it exists and check stock
  SELECT * INTO v_inventory
  FROM public.inventory
  WHERE product_id = p_product_id AND stock_date = p_scheduled_date
  FOR UPDATE;

  IF FOUND THEN
    IF v_inventory.remaining_ml < p_quantity_ml THEN
      RAISE EXCEPTION 'Insufficient milk stock available for %', p_scheduled_date;
    END IF;
    UPDATE public.inventory
    SET sold_ml = sold_ml + p_quantity_ml,
        remaining_ml = remaining_ml - p_quantity_ml
    WHERE id = v_inventory.id;
  END IF;

  -- Server-side price calculation
  v_subtotal := ROUND((v_product.current_price_per_unit * p_quantity_ml) / v_product.base_unit_ml, 2);

  IF p_delivery_method = 'home_delivery' THEN
    SELECT value INTO v_setting_delivery FROM public.business_settings WHERE key = 'delivery_pricing';
    IF FOUND THEN
      v_base_charge := COALESCE((v_setting_delivery->>'default_charge')::NUMERIC, 0);
      v_free_above := COALESCE((v_setting_delivery->>'free_above')::NUMERIC, 0);
      IF v_free_above > 0 AND v_subtotal >= v_free_above THEN
        v_delivery_charge := 0;
      ELSE
        v_delivery_charge := v_base_charge;
      END IF;
    END IF;
  END IF;

  -- Apply offer if valid
  IF p_offer_id IS NOT NULL THEN
    SELECT * INTO v_offer FROM public.offers
    WHERE id = p_offer_id
      AND is_active = TRUE
      AND valid_from <= NOW()
      AND (valid_until IS NULL OR valid_until >= NOW())
      AND v_subtotal >= min_order_amount;
    IF FOUND THEN
      IF v_offer.discount_type = 'flat' THEN
        v_discount := LEAST(v_offer.discount_value, v_subtotal);
      ELSE
        v_discount := ROUND((v_subtotal * v_offer.discount_value) / 100, 2);
        IF v_offer.max_discount_amount IS NOT NULL THEN
          v_discount := LEAST(v_discount, v_offer.max_discount_amount);
        END IF;
      END IF;
    END IF;
  END IF;

  v_total := GREATEST(0, v_subtotal + v_delivery_charge - v_discount);

  v_qty_label := CASE
    WHEN p_quantity_ml >= 1000 THEN (p_quantity_ml / 1000.0)::TEXT || ' L'
    ELSE p_quantity_ml::TEXT || ' ml'
  END;

  -- Insert order
  INSERT INTO public.orders (
    customer_id, delivery_method, delivery_slot_id, scheduled_date,
    address_id, address_snapshot, subtotal_amount, delivery_charge,
    discount_amount, total_amount, offer_id, payment_method,
    payment_status, order_status, notes, idempotency_key
  ) VALUES (
    v_customer_id, p_delivery_method, p_delivery_slot_id, p_scheduled_date,
    p_address_id, v_address_snapshot, v_subtotal, v_delivery_charge,
    v_discount, v_total, p_offer_id, p_payment_method,
    'pending', 'pending', p_notes, p_idempotency_key
  ) RETURNING id, order_number INTO v_order_id, v_order_number;

  -- Insert order item snapshot
  INSERT INTO public.order_items (
    order_id, product_id, product_name_snapshot, unit_price_snapshot,
    base_unit_ml_snapshot, quantity_ml, quantity_label, line_total
  ) VALUES (
    v_order_id, v_product.id, v_product.name, v_product.current_price_per_unit,
    v_product.base_unit_ml, p_quantity_ml, v_qty_label, v_subtotal
  );

  -- Record inventory transaction if inventory row existed
  IF v_inventory.id IS NOT NULL THEN
    INSERT INTO public.inventory_transactions (
      inventory_id, product_id, transaction_type, quantity_ml, reference_order_id, notes, created_by
    ) VALUES (
      v_inventory.id, p_product_id, 'sold', -p_quantity_ml, v_order_id, 'Order ' || v_order_number, v_customer_id
    );
  END IF;

  -- Record initial status history
  INSERT INTO public.order_status_history (order_id, previous_status, new_status, changed_by, notes)
  VALUES (v_order_id, NULL, 'pending', v_customer_id, 'Order placed by customer');

  -- Create initial payment record
  INSERT INTO public.payments (
    order_id, customer_id, gateway, amount, status, idempotency_key
  ) VALUES (
    v_order_id, v_customer_id,
    CASE WHEN p_payment_method = 'online' THEN 'cashfree' ELSE 'cash' END,
    v_total, 'pending',
    COALESCE(p_idempotency_key || '_pay', v_order_id::TEXT || '_pay')
  ) RETURNING id INTO v_payment_id;

  -- Notify active Admins & Super Admins
  FOR v_admin IN
    SELECT DISTINCT ur.user_id
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.is_active = TRUE AND r.code IN ('admin', 'super_admin')
  LOOP
    INSERT INTO public.notifications (
      user_id, target_role, type, title, title_hi, body, body_hi, data, dedupe_key
    ) VALUES (
      v_admin.user_id, 'admin', 'new_order',
      'New Milk Order ' || v_order_number,
      'नया दूध ऑर्डर ' || v_order_number,
      v_customer_name || ' ordered ' || v_qty_label || ' (' || v_product.name || ') • ₹' || v_total::TEXT,
      v_customer_name || ' ने ' || v_qty_label || ' (' || v_product.name_hi || ') ऑर्डर किया • ₹' || v_total::TEXT,
      jsonb_build_object('order_id', v_order_id, 'order_number', v_order_number),
      'new_order_' || v_order_id::TEXT || '_' || v_admin.user_id::TEXT
    ) ON CONFLICT (dedupe_key) DO NOTHING;
  END LOOP;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'payment_id', v_payment_id,
    'total_amount', v_total,
    'idempotent_replay', FALSE
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 4. TRANSACTION-SAFE ORDER STATUS UPDATE
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_order_status_tx(
  p_order_id UUID,
  p_new_status TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_order RECORD;
  v_item RECORD;
  v_inv RECORD;
  v_is_customer BOOLEAN;
  v_is_admin BOOLEAN;
  v_is_partner BOOLEAN;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  v_is_customer := (v_order.customer_id = v_actor);
  v_is_admin := public.is_admin_or_super(v_actor);
  v_is_partner := EXISTS (
    SELECT 1 FROM public.delivery_assignments da
    WHERE da.order_id = p_order_id AND da.partner_id = public.get_my_partner_id()
  );

  -- Authorization rules
  IF p_new_status = 'cancelled' THEN
    IF v_is_customer AND v_order.order_status NOT IN ('pending', 'confirmed') THEN
      RAISE EXCEPTION 'Order can no longer be cancelled by customer';
    ELSIF NOT (v_is_customer OR v_is_admin) THEN
      RAISE EXCEPTION 'Not authorized to cancel this order';
    END IF;
  ELSIF NOT (v_is_admin OR (v_is_partner AND p_new_status IN ('picked_up', 'out_for_delivery', 'delivered'))) THEN
    RAISE EXCEPTION 'Not authorized to update order status to %', p_new_status;
  END IF;

  -- Reverse inventory if cancelling from non-cancelled state
  IF p_new_status = 'cancelled' AND v_order.order_status <> 'cancelled' THEN
    FOR v_item IN SELECT * FROM public.order_items WHERE order_id = p_order_id LOOP
      SELECT * INTO v_inv FROM public.inventory
      WHERE product_id = v_item.product_id AND stock_date = v_order.scheduled_date
      FOR UPDATE;

      IF FOUND THEN
        UPDATE public.inventory
        SET sold_ml = GREATEST(0, sold_ml - v_item.quantity_ml),
            remaining_ml = remaining_ml + v_item.quantity_ml
        WHERE id = v_inv.id;

        INSERT INTO public.inventory_transactions (
          inventory_id, product_id, transaction_type, quantity_ml, reference_order_id, notes, created_by
        ) VALUES (
          v_inv.id, v_item.product_id, 'order_reversal', v_item.quantity_ml, p_order_id,
          'Cancelled ' || v_order.order_number, v_actor
        );
      END IF;
    END LOOP;
  END IF;

  UPDATE public.orders
  SET order_status = p_new_status,
      cancellation_reason = CASE WHEN p_new_status = 'cancelled' THEN p_notes ELSE cancellation_reason END,
      cancelled_by = CASE WHEN p_new_status = 'cancelled' THEN v_actor ELSE cancelled_by END
  WHERE id = p_order_id;

  INSERT INTO public.order_status_history (order_id, previous_status, new_status, changed_by, notes)
  VALUES (p_order_id, v_order.order_status, p_new_status, v_actor, p_notes);

  -- Notify customer
  INSERT INTO public.notifications (
    user_id, target_role, type, title, title_hi, body, body_hi, data, dedupe_key
  ) VALUES (
    v_order.customer_id, 'customer', 'order_status',
    'Order ' || v_order.order_number || ' ' || REPLACE(INITCAP(p_new_status), '_', ' '),
    'ऑर्डर ' || v_order.order_number || ' अपडेट',
    'Your order status is now: ' || REPLACE(INITCAP(p_new_status), '_', ' '),
    'आपके ऑर्डर की स्थिति अब है: ' || p_new_status,
    jsonb_build_object('order_id', p_order_id, 'order_number', v_order.order_number, 'status', p_new_status),
    'status_' || p_order_id::TEXT || '_' || p_new_status
  ) ON CONFLICT (dedupe_key) DO NOTHING;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, old_data, new_data)
  VALUES (
    v_actor, 'order_status_changed', 'order', p_order_id::TEXT,
    jsonb_build_object('order_status', v_order.order_status),
    jsonb_build_object('order_status', p_new_status, 'notes', p_notes)
  );

  RETURN jsonb_build_object('success', TRUE, 'order_id', p_order_id, 'new_status', p_new_status);
END;
$$;

-- ------------------------------------------------------------------------------
-- 5. TRANSACTION-SAFE CASH COLLECTION CONFIRMATION
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.confirm_cash_collection_tx(
  p_order_id UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_order RECORD;
  v_payment RECORD;
  v_is_authorized BOOLEAN;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  v_is_authorized := public.is_admin_or_super(v_actor) OR EXISTS (
    SELECT 1 FROM public.delivery_assignments da
    WHERE da.order_id = p_order_id AND da.partner_id = public.get_my_partner_id()
  );

  IF NOT v_is_authorized THEN
    RAISE EXCEPTION 'Not authorized to confirm cash collection';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.payment_method <> 'cash' THEN
    RAISE EXCEPTION 'Order is not a cash payment order';
  END IF;

  SELECT * INTO v_payment FROM public.payments WHERE order_id = p_order_id FOR UPDATE;
  IF v_payment.status = 'paid' THEN
    RETURN jsonb_build_object('success', TRUE, 'already_paid', TRUE);
  END IF;

  UPDATE public.payments
  SET status = 'paid',
      collected_by = v_actor,
      collected_at = NOW(),
      verified_at = NOW()
  WHERE id = v_payment.id;

  UPDATE public.orders
  SET payment_status = 'paid'
  WHERE id = p_order_id;

  INSERT INTO public.payment_events (payment_id, event_type, payload, signature_verified)
  VALUES (
    v_payment.id, 'cash_collected',
    jsonb_build_object('collected_by', v_actor, 'notes', p_notes),
    TRUE
  );

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, new_data)
  VALUES (
    v_actor, 'cash_collection_confirmed', 'payment', v_payment.id::TEXT,
    jsonb_build_object('order_id', p_order_id, 'amount', v_payment.amount)
  );

  RETURN jsonb_build_object('success', TRUE, 'payment_id', v_payment.id);
END;
$$;

-- ------------------------------------------------------------------------------
-- 6. TRANSACTION-SAFE INVENTORY ADJUSTMENT
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.adjust_inventory_tx(
  p_product_id UUID,
  p_stock_date DATE,
  p_transaction_type TEXT,
  p_quantity_ml INTEGER,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_inv RECORD;
  v_new_remaining INTEGER;
BEGIN
  IF NOT (public.is_admin_or_super(v_actor) OR public.has_permission(v_actor, 'inventory.update')) THEN
    RAISE EXCEPTION 'Unauthorized inventory update';
  END IF;

  IF p_transaction_type NOT IN ('opening', 'received', 'wastage', 'adjustment') THEN
    RAISE EXCEPTION 'Invalid inventory transaction type';
  END IF;

  INSERT INTO public.inventory (product_id, stock_date)
  VALUES (p_product_id, p_stock_date)
  ON CONFLICT (product_id, stock_date) DO NOTHING;

  SELECT * INTO v_inv FROM public.inventory
  WHERE product_id = p_product_id AND stock_date = p_stock_date
  FOR UPDATE;

  IF p_transaction_type = 'opening' THEN
    v_new_remaining := GREATEST(0, p_quantity_ml + v_inv.received_ml - v_inv.sold_ml - v_inv.wastage_ml + v_inv.adjusted_ml);
    UPDATE public.inventory SET opening_stock_ml = p_quantity_ml, remaining_ml = v_new_remaining WHERE id = v_inv.id;
  ELSIF p_transaction_type = 'received' THEN
    v_new_remaining := v_inv.remaining_ml + p_quantity_ml;
    UPDATE public.inventory SET received_ml = received_ml + p_quantity_ml, remaining_ml = v_new_remaining WHERE id = v_inv.id;
  ELSIF p_transaction_type = 'wastage' THEN
    v_new_remaining := GREATEST(0, v_inv.remaining_ml - p_quantity_ml);
    UPDATE public.inventory SET wastage_ml = wastage_ml + p_quantity_ml, remaining_ml = v_new_remaining WHERE id = v_inv.id;
  ELSIF p_transaction_type = 'adjustment' THEN
    v_new_remaining := GREATEST(0, v_inv.remaining_ml + p_quantity_ml);
    UPDATE public.inventory SET adjusted_ml = adjusted_ml + p_quantity_ml, remaining_ml = v_new_remaining WHERE id = v_inv.id;
  END IF;

  INSERT INTO public.inventory_transactions (
    inventory_id, product_id, transaction_type, quantity_ml, notes, created_by
  ) VALUES (
    v_inv.id, p_product_id, p_transaction_type, p_quantity_ml, p_notes, v_actor
  );

  RETURN jsonb_build_object('success', TRUE, 'remaining_ml', v_new_remaining);
END;
$$;

-- ------------------------------------------------------------------------------
-- 7. GPS RETENTION CLEANUP
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cleanup_expired_gps_locations()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_retention_days INTEGER := 30;
  v_deleted INTEGER;
BEGIN
  SELECT COALESCE((value->>'retention_days')::INTEGER, 30)
  INTO v_retention_days
  FROM public.business_settings WHERE key = 'gps_config';

  DELETE FROM public.delivery_locations
  WHERE recorded_at < NOW() - (v_retention_days || ' days')::INTERVAL;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

-- ------------------------------------------------------------------------------
-- 8. REALTIME PUBLICATION
-- ------------------------------------------------------------------------------
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_assignments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_partners;
ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_locations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.inventory;

-- ------------------------------------------------------------------------------
-- 9. SEED DATA (ROLES, PERMISSIONS, DEFAULT ₹90/L MILK, SLOTS, SETTINGS)
-- ------------------------------------------------------------------------------
INSERT INTO public.roles (code, name, description) VALUES
  ('customer', 'Customer', 'Dairy customer placing milk orders and tracking deliveries'),
  ('admin', 'Admin', 'Dairy operations administrator'),
  ('super_admin', 'Super Admin', 'Owner with full authorization over staff, roles, and settings'),
  ('delivery_partner', 'Delivery Partner', 'Delivery staff executing assigned deliveries')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.permissions (code, module, description) VALUES
  ('orders.view', 'orders', 'View all customer orders'),
  ('orders.update', 'orders', 'Confirm and update order statuses'),
  ('orders.cancel', 'orders', 'Cancel orders'),
  ('payments.view', 'payments', 'View payments and receipts'),
  ('payments.verify', 'payments', 'Verify cash and online payments'),
  ('payments.refund', 'payments', 'Initiate customer refunds'),
  ('inventory.view', 'inventory', 'View daily milk stock'),
  ('inventory.update', 'inventory', 'Update milk stock, wastage, and adjustments'),
  ('customers.view', 'customers', 'View customer directory and order history'),
  ('customers.manage', 'customers', 'Update or disable customer accounts'),
  ('delivery.assign', 'delivery', 'Assign and reassign delivery partners'),
  ('delivery.track', 'delivery', 'View live delivery map and GPS positions'),
  ('delivery.manage', 'delivery', 'Manage delivery partner profiles'),
  ('staff.manage', 'staff', 'Manage admins and role permissions'),
  ('reports.view', 'reports', 'View analytics and sales reports'),
  ('settings.manage', 'settings', 'Manage business settings, pricing, and slots')
ON CONFLICT (code) DO NOTHING;

-- Default Admin permissions (everything except staff.manage and settings.manage which belong to Super Admin by default)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code NOT IN ('staff.manage')
WHERE r.code = 'admin'
ON CONFLICT DO NOTHING;

-- Super Admin gets all permissions
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.code = 'super_admin'
ON CONFLICT DO NOTHING;

-- Initial Milk Product at ₹90/Litre
INSERT INTO public.products (
  name, name_hi, description, description_hi, unit_label, base_unit_ml,
  current_price_per_unit, available_quantities_ml, is_active, is_featured, sort_order
) VALUES (
  'Fresh Farm Milk',
  'ताज़ा फार्म दूध',
  'Pure, unadulterated farm-fresh milk delivered daily from Malik Dairy.',
  'मलिक डेयरी से प्रतिदिन ताज़ा और शुद्ध दूध।',
  'Litre',
  1000,
  90.00,
  ARRAY[250, 500, 1000, 2000, 5000],
  TRUE,
  TRUE,
  1
);

-- Initial Delivery Slots
INSERT INTO public.delivery_slots (label, label_hi, start_time, end_time, slot_type, sort_order) VALUES
  ('Morning Slot (6:00 AM - 8:30 AM)', 'सुबह का स्लॉट (6:00 AM - 8:30 AM)', '06:00', '08:30', 'both', 1),
  ('Midday Slot (11:00 AM - 1:00 PM)', 'दोपहर का स्लॉट (11:00 AM - 1:00 PM)', '11:00', '13:00', 'both', 2),
  ('Evening Slot (5:30 PM - 8:00 PM)', 'शाम का स्लॉट (5:30 PM - 8:00 PM)', '17:30', '20:00', 'both', 3);

-- Initial Business Settings (Dairy address intentionally unconfigured until Super Admin sets it)
INSERT INTO public.business_settings (key, value) VALUES
  ('dairy_location', '{"configured": false, "name": "Malik Dairy", "address": null, "latitude": null, "longitude": null, "pickup_instructions": null}'::JSONB),
  ('delivery_pricing', '{"default_charge": 0, "free_above": 0}'::JSONB),
  ('payment_config', '{"online_enabled": true, "cash_enabled": true}'::JSONB),
  ('gps_config', '{"update_interval_sec": 8, "min_distance_m": 15, "retention_days": 30}'::JSONB)
ON CONFLICT (key) DO NOTHING;
