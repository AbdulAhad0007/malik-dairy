-- ==============================================================================
-- MALIK DAIRY — BULK MILK REQUESTS TABLE & RLS
-- Migration: 202612180001_bulk_milk_requests.sql
-- ==============================================================================

CREATE SEQUENCE IF NOT EXISTS public.bulk_request_seq START 2001;

CREATE TABLE IF NOT EXISTS public.bulk_milk_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number TEXT NOT NULL UNIQUE DEFAULT ('BLK-' || nextval('public.bulk_request_seq')::TEXT),
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  mobile_number TEXT NOT NULL,
  quantity_litres NUMERIC(10, 2) NOT NULL CHECK (quantity_litres > 0),
  required_date DATE NOT NULL,
  delivery_method TEXT NOT NULL CHECK (delivery_method IN ('home_delivery', 'self_pickup')),
  delivery_address TEXT,
  notes TEXT,
  custom_price_per_litre NUMERIC(10, 2),
  quoted_total_amount NUMERIC(10, 2),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'under_review', 'quotation_sent', 'accepted', 'rejected', 'converted_to_order')
  ),
  admin_notes TEXT,
  converted_order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_bulk_requests_updated
  BEFORE UPDATE ON public.bulk_milk_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.bulk_milk_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Customers read own bulk requests" ON public.bulk_milk_requests
  FOR SELECT USING (customer_id = auth.uid() OR public.is_admin_or_super());

CREATE POLICY "Customers create own bulk requests" ON public.bulk_milk_requests
  FOR INSERT WITH CHECK (customer_id = auth.uid());

CREATE POLICY "Admins update bulk requests" ON public.bulk_milk_requests
  FOR UPDATE USING (public.is_admin_or_super()) WITH CHECK (public.is_admin_or_super());

-- Ensure Fresh Milk has exact 6 quantity variants
UPDATE public.products
SET available_quantities_ml = ARRAY[500, 1000, 2000, 3000, 5000, 10000],
    name = 'Fresh Milk',
    name_hi = 'ताज़ा दूध',
    description = 'Pure and fresh daily milk delivered from Malik Dairy.',
    description_hi = 'मलिक डेयरी से शुद्ध और ताज़ा दैनिक दूध।'
WHERE sort_order = 1;

CREATE INDEX IF NOT EXISTS idx_bulk_requests_customer ON public.bulk_milk_requests(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bulk_requests_status ON public.bulk_milk_requests(status, created_at DESC);

ALTER PUBLICATION supabase_realtime ADD TABLE public.bulk_milk_requests;
