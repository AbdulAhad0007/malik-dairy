-- ==============================================================================
-- MALIK DAIRY — ROW LEVEL SECURITY (RLS) & AUTHORIZATION HELPERS
-- Migration: 202612160002_rls_policies.sql
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. SECURITY DEFINER HELPER FUNCTIONS
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_role(p_user_id UUID, p_role_code TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = p_user_id
      AND ur.is_active = TRUE
      AND r.code = p_role_code
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin(p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(p_user_id, 'super_admin');
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_super(p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(p_user_id, 'admin') OR public.has_role(p_user_id, 'super_admin');
$$;

CREATE OR REPLACE FUNCTION public.has_permission(p_user_id UUID, p_perm_code TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    CASE
      WHEN public.is_super_admin(p_user_id) THEN TRUE
      ELSE (
        -- Check explicit user override first
        COALESCE(
          (
            SELECT up.is_granted
            FROM public.user_permissions up
            JOIN public.permissions p ON p.id = up.permission_id
            WHERE up.user_id = p_user_id AND p.code = p_perm_code
            LIMIT 1
          ),
          -- Fallback to role-based permissions
          EXISTS (
            SELECT 1
            FROM public.user_roles ur
            JOIN public.role_permissions rp ON rp.role_id = ur.role_id
            JOIN public.permissions p ON p.id = rp.permission_id
            WHERE ur.user_id = p_user_id
              AND ur.is_active = TRUE
              AND p.code = p_perm_code
          )
        )
      )
    END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_partner_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.delivery_partners WHERE user_id = auth.uid() LIMIT 1;
$$;

-- ------------------------------------------------------------------------------
-- 2. ENABLE RLS ON ALL TABLES
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_price_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_verifications ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- 3. POLICIES
-- ------------------------------------------------------------------------------

-- PROFILES
CREATE POLICY "Users view own profile" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin_or_super() OR (
    -- Delivery partners can view customer name/mobile for their active assigned orders
    EXISTS (
      SELECT 1 FROM public.delivery_assignments da
      JOIN public.orders o ON o.id = da.order_id
      WHERE da.partner_id = public.get_my_partner_id()
        AND da.status IN ('assigned', 'accepted', 'picked_up', 'out_for_delivery')
        AND o.customer_id = profiles.id
    )
  ));

CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

CREATE POLICY "Admins update customer profiles" ON public.profiles
  FOR UPDATE USING (public.has_permission(auth.uid(), 'customers.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'customers.manage'));

-- ROLES & PERMISSIONS (Read-only for authenticated, write for Super Admin only)
CREATE POLICY "Authenticated read roles" ON public.roles
  FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "Authenticated read permissions" ON public.permissions
  FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "Authenticated read role_permissions" ON public.role_permissions
  FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "Users read own roles" ON public.user_roles
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin_or_super());

CREATE POLICY "Super Admin manage user_roles" ON public.user_roles
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Users read own permissions" ON public.user_permissions
  FOR SELECT USING (user_id = auth.uid() OR public.is_super_admin());

CREATE POLICY "Super Admin manage user_permissions" ON public.user_permissions
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- USER ADDRESSES
CREATE POLICY "Users manage own addresses" ON public.user_addresses
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins read addresses" ON public.user_addresses
  FOR SELECT USING (public.is_admin_or_super());

-- PRODUCTS, PRICE HISTORY, SLOTS, OFFERS
CREATE POLICY "Anyone authenticated reads active products" ON public.products
  FOR SELECT TO authenticated USING (is_active = TRUE OR public.is_admin_or_super());

CREATE POLICY "Admins manage products" ON public.products
  FOR ALL USING (public.has_permission(auth.uid(), 'settings.manage') OR public.is_super_admin())
  WITH CHECK (public.has_permission(auth.uid(), 'settings.manage') OR public.is_super_admin());

CREATE POLICY "Admins read price history" ON public.product_price_history
  FOR SELECT USING (public.is_admin_or_super());

CREATE POLICY "Authenticated read active slots" ON public.delivery_slots
  FOR SELECT TO authenticated USING (is_active = TRUE OR public.is_admin_or_super());

CREATE POLICY "Super Admin manage slots" ON public.delivery_slots
  FOR ALL USING (public.is_super_admin() OR public.has_permission(auth.uid(), 'settings.manage'))
  WITH CHECK (public.is_super_admin() OR public.has_permission(auth.uid(), 'settings.manage'));

CREATE POLICY "Authenticated read active offers" ON public.offers
  FOR SELECT TO authenticated USING (is_active = TRUE OR public.is_admin_or_super());

CREATE POLICY "Admins manage offers" ON public.offers
  FOR ALL USING (public.is_admin_or_super()) WITH CHECK (public.is_admin_or_super());

-- INVENTORY
CREATE POLICY "Admins view and manage inventory" ON public.inventory
  FOR ALL USING (public.has_permission(auth.uid(), 'inventory.view') OR public.is_admin_or_super())
  WITH CHECK (public.has_permission(auth.uid(), 'inventory.update') OR public.is_super_admin());

CREATE POLICY "Admins view inventory transactions" ON public.inventory_transactions
  FOR SELECT USING (public.has_permission(auth.uid(), 'inventory.view') OR public.is_admin_or_super());

-- ORDERS & ITEMS & HISTORY
CREATE POLICY "Customers read own orders" ON public.orders
  FOR SELECT USING (
    customer_id = auth.uid()
    OR public.is_admin_or_super()
    OR EXISTS (
      SELECT 1 FROM public.delivery_assignments da
      WHERE da.order_id = orders.id
        AND da.partner_id = public.get_my_partner_id()
    )
  );

CREATE POLICY "Admins update orders" ON public.orders
  FOR UPDATE USING (public.has_permission(auth.uid(), 'orders.update') OR public.is_admin_or_super())
  WITH CHECK (public.has_permission(auth.uid(), 'orders.update') OR public.is_admin_or_super());

CREATE POLICY "Read order items" ON public.order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND (
          o.customer_id = auth.uid()
          OR public.is_admin_or_super()
          OR EXISTS (
            SELECT 1 FROM public.delivery_assignments da
            WHERE da.order_id = o.id AND da.partner_id = public.get_my_partner_id()
          )
        )
    )
  );

CREATE POLICY "Read order status history" ON public.order_status_history
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_status_history.order_id
        AND (o.customer_id = auth.uid() OR public.is_admin_or_super())
    )
  );

-- PAYMENTS, EVENTS & REFUNDS
CREATE POLICY "Customers read own payments" ON public.payments
  FOR SELECT USING (
    customer_id = auth.uid()
    OR public.is_admin_or_super()
    OR EXISTS (
      SELECT 1 FROM public.delivery_assignments da
      WHERE da.order_id = payments.order_id
        AND da.partner_id = public.get_my_partner_id()
    )
  );

CREATE POLICY "Admins read payment events" ON public.payment_events
  FOR SELECT USING (public.is_admin_or_super());

CREATE POLICY "Read refunds" ON public.refunds
  FOR SELECT USING (
    public.is_admin_or_super()
    OR EXISTS (
      SELECT 1 FROM public.orders o WHERE o.id = refunds.order_id AND o.customer_id = auth.uid()
    )
  );

-- DELIVERY PARTNERS, ASSIGNMENTS, STOPS & LIVE LOCATIONS
CREATE POLICY "Partners read own profile and admins read all" ON public.delivery_partners
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_admin_or_super()
    OR EXISTS (
      -- Customer can see assigned partner details ONLY when delivery is active
      SELECT 1 FROM public.delivery_assignments da
      JOIN public.orders o ON o.id = da.order_id
      WHERE da.partner_id = delivery_partners.id
        AND o.customer_id = auth.uid()
        AND da.status IN ('assigned', 'accepted', 'picked_up', 'out_for_delivery')
    )
  );

CREATE POLICY "Partners update own duty status" ON public.delivery_partners
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins manage delivery partners" ON public.delivery_partners
  FOR ALL USING (public.is_admin_or_super()) WITH CHECK (public.is_admin_or_super());

CREATE POLICY "Read delivery assignments" ON public.delivery_assignments
  FOR SELECT USING (
    partner_id = public.get_my_partner_id()
    OR public.is_admin_or_super()
    OR EXISTS (
      SELECT 1 FROM public.orders o WHERE o.id = delivery_assignments.order_id AND o.customer_id = auth.uid()
    )
  );

CREATE POLICY "Admins manage delivery assignments" ON public.delivery_assignments
  FOR ALL USING (public.is_admin_or_super()) WITH CHECK (public.is_admin_or_super());

CREATE POLICY "Partners update own assignment status" ON public.delivery_assignments
  FOR UPDATE USING (partner_id = public.get_my_partner_id())
  WITH CHECK (partner_id = public.get_my_partner_id());

CREATE POLICY "Read and manage delivery stops" ON public.delivery_stops
  FOR ALL USING (
    partner_id = public.get_my_partner_id() OR public.is_admin_or_super()
  )
  WITH CHECK (
    partner_id = public.get_my_partner_id() OR public.is_admin_or_super()
  );

CREATE POLICY "Partners insert own locations" ON public.delivery_locations
  FOR INSERT WITH CHECK (partner_id = public.get_my_partner_id());

CREATE POLICY "Authorized read delivery locations" ON public.delivery_locations
  FOR SELECT USING (
    partner_id = public.get_my_partner_id()
    OR public.is_admin_or_super()
    OR EXISTS (
      -- Customer can ONLY view live GPS when their order is picked_up or out_for_delivery
      SELECT 1 FROM public.delivery_assignments da
      JOIN public.orders o ON o.id = da.order_id
      WHERE da.id = delivery_locations.assignment_id
        AND o.customer_id = auth.uid()
        AND da.status IN ('picked_up', 'out_for_delivery')
    )
  );

CREATE POLICY "Read delivery status history" ON public.delivery_status_history
  FOR SELECT USING (
    public.is_admin_or_super()
    OR EXISTS (
      SELECT 1 FROM public.delivery_assignments da
      WHERE da.id = delivery_status_history.assignment_id
        AND da.partner_id = public.get_my_partner_id()
    )
  );

-- NOTIFICATIONS, PREFERENCES, SETTINGS, AUDIT LOGS, DEVICE TOKENS
CREATE POLICY "Users manage own notifications" ON public.notifications
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Users mark own notifications read" ON public.notifications
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users manage own notification preferences" ON public.notification_preferences
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Authenticated read public business settings" ON public.business_settings
  FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "Super Admin manage business settings" ON public.business_settings
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Admins read audit logs" ON public.audit_logs
  FOR SELECT USING (public.is_admin_or_super());

CREATE POLICY "Users manage own device tokens" ON public.device_tokens
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- OTP VERIFICATIONS: NO client access (Edge Functions use service_role)
CREATE POLICY "Deny all client access to otp_verifications" ON public.otp_verifications
  FOR ALL USING (FALSE) WITH CHECK (FALSE);
