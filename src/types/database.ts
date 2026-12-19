export type UserRoleCode = 'customer' | 'admin' | 'super_admin' | 'delivery_partner';
export type LanguageCode = 'en' | 'hi';
export type ThemePreference = 'light' | 'dark' | 'system';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready_for_pickup'
  | 'assigned'
  | 'picked_up'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'failed';

export type PaymentStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'refund_initiated'
  | 'refund_successful';

export type DeliveryMethod = 'home_delivery' | 'self_pickup';
export type PaymentMethod = 'online' | 'cash';

export type BulkRequestStatus =
  | 'pending'
  | 'under_review'
  | 'quotation_sent'
  | 'accepted'
  | 'rejected'
  | 'converted_to_order';

export interface BulkMilkRequest {
  id: string;
  request_number: string;
  customer_id: string;
  customer_name: string;
  mobile_number: string;
  quantity_litres: number;
  required_date: string;
  delivery_method: DeliveryMethod;
  delivery_address: string | null;
  notes: string | null;
  custom_price_per_litre: number | null;
  quoted_total_amount: number | null;
  status: BulkRequestStatus;
  admin_notes: string | null;
  converted_order_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  full_name: string;
  mobile_number: string;
  is_active: boolean;
  preferred_language: LanguageCode;
  preferred_theme: ThemePreference;
  default_order_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserAddress {
  id: string;
  user_id: string;
  label: string;
  house_number: string;
  street: string;
  area_locality: string;
  landmark: string | null;
  pincode: string;
  additional_info: string | null;
  latitude: number | null;
  longitude: number | null;
  is_default: boolean;
}

export interface Product {
  id: string;
  name: string;
  name_hi: string;
  description: string;
  description_hi: string;
  image_url: string | null;
  unit_label: string;
  base_unit_ml: number;
  current_price_per_unit: number;
  available_quantities_ml: number[];
  is_active: boolean;
  is_featured: boolean;
  sort_order: number;
}

export interface DeliverySlot {
  id: string;
  label: string;
  label_hi: string;
  start_time: string;
  end_time: string;
  slot_type: 'home_delivery' | 'self_pickup' | 'both';
  is_active: boolean;
}

export interface Offer {
  id: string;
  title: string;
  title_hi: string;
  description: string;
  description_hi: string;
  discount_type: 'flat' | 'percent';
  discount_value: number;
  min_order_amount: number;
  max_discount_amount: number | null;
  is_active: boolean;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  product_name_snapshot: string;
  unit_price_snapshot: number;
  base_unit_ml_snapshot: number;
  quantity_ml: number;
  quantity_label: string;
  line_total: number;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  delivery_method: DeliveryMethod;
  delivery_slot_id: string | null;
  scheduled_date: string;
  address_id: string | null;
  address_snapshot: Partial<UserAddress> | null;
  subtotal_amount: number;
  delivery_charge: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  cancellation_reason: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  order_items?: OrderItem[];
  customer?: Pick<Profile, 'id' | 'full_name' | 'mobile_number'>;
  delivery_assignments?: DeliveryAssignment[];
}

export interface Payment {
  id: string;
  order_id: string;
  customer_id: string;
  gateway: 'cashfree' | 'cash';
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  payment_mode: string | null;
  amount: number;
  currency: string;
  status: PaymentStatus;
  collected_by: string | null;
  collected_at: string | null;
  verified_at: string | null;
  created_at: string;
  order?: Pick<Order, 'order_number' | 'delivery_method' | 'order_status'>;
}

export interface DeliveryPartner {
  id: string;
  user_id: string;
  vehicle_number: string | null;
  vehicle_type: string | null;
  is_available: boolean;
  is_on_duty: boolean;
  current_latitude: number | null;
  current_longitude: number | null;
  last_location_at: string | null;
  total_deliveries: number;
  profile?: Pick<Profile, 'full_name' | 'mobile_number'>;
}

export interface DeliveryAssignment {
  id: string;
  order_id: string;
  partner_id: string;
  status: 'assigned' | 'accepted' | 'picked_up' | 'out_for_delivery' | 'delivered' | 'reassigned' | 'cancelled';
  route_sequence: number;
  straight_line_distance_m: number | null;
  estimated_distance_m: number | null;
  estimated_eta_seconds: number | null;
  eta_provider: string | null;
  eta_updated_at: string | null;
  partner?: DeliveryPartner;
  order?: Order;
}

export interface AppNotification {
  id: string;
  user_id: string;
  target_role: string | null;
  type: string;
  title: string;
  title_hi: string;
  body: string;
  body_hi: string;
  data: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface InventoryRecord {
  id: string;
  product_id: string;
  stock_date: string;
  opening_stock_ml: number;
  received_ml: number;
  sold_ml: number;
  wastage_ml: number;
  adjusted_ml: number;
  remaining_ml: number;
  low_stock_threshold_ml: number;
  product?: Pick<Product, 'name' | 'name_hi'>;
}

export interface DairyLocationSetting {
  configured: boolean;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  pickup_instructions: string | null;
}
