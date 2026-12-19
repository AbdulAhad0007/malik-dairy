# Malik Dairy — Milk Ordering, Dairy Management & Real-Time Delivery Tracking

**Tagline:** `FRESHNESS YOU CAN TRUST`

A single, production-ready Android application built with **React Native (Expo SDK 58)**, **TypeScript**, and **Supabase** supporting four role-based dashboards: **Customer**, **Admin**, **Super Admin**, and **Delivery Partner**.

---

## 1. Architecture Overview

- **Mobile App (`src/`)**:
  - **Authentication (`src/screens/auth/`)**: Mobile number + 2Factor.in SMS OTP verification, new customer registration with address fields, secure session persistence (`expo-secure-store`).
  - **Customer Dashboard (`src/screens/customer/`)**: 4 bottom tabs (`Home`, `Orders`, `Payments`, `Profile`), dynamic milk rate (initial ₹90/Litre), Home Delivery & Self Pickup ordering, Cashfree online checkout, live delivery tracking via Leaflet + OpenStreetMap + OSRM + Haversine.
  - **Admin Dashboard (`src/screens/admin/`)**: 4 bottom tabs (`Dashboard`, `Orders`, `Customers`, `More`), real-time KPIs with date filters, order management, partner assignment, cash collection verification, inventory & price management, Live Delivery Map.
  - **Super Admin Control (`src/screens/admin/SuperAdminControlScreen.tsx`)**: Authorize/revoke Admins & Delivery Partners, configure dairy pickup address & coordinates, view audit logs.
  - **Delivery Partner Dashboard (`src/screens/partner/`)**: Duty toggle, assigned deliveries, multi-step workflow, Android foreground-service GPS tracking (`src/services/locationTracker.ts`) with offline queue, cash collection confirmation.
  - **Themes & Localization (`src/theme/`, `src/i18n/`)**: Light, Dark, and System Default themes; complete English (`en`) and Hindi (`hi`) translations.

- **Backend (`supabase/`)**:
  - **Migrations (`supabase/migrations/`)**:
    - `202612160001_initial_schema.sql`: Normalized PostgreSQL tables (`profiles`, `roles`, `permissions`, `role_permissions`, `user_roles`, `user_permissions`, `user_addresses`, `products`, `product_price_history`, `inventory`, `inventory_transactions`, `delivery_slots`, `offers`, `orders`, `order_items`, `order_status_history`, `payments`, `payment_events`, `refunds`, `delivery_partners`, `delivery_assignments`, `delivery_stops`, `delivery_locations`, `delivery_status_history`, `notifications`, `notification_preferences`, `business_settings`, `audit_logs`, `device_tokens`, `otp_verifications`).
    - `202612160002_rls_policies.sql`: Strict Row Level Security policies and `SECURITY DEFINER` role/permission helpers.
    - `202612160003_functions_and_triggers.sql`: Transaction-safe RPCs (`create_order_tx`, `update_order_status_tx`, `confirm_cash_collection_tx`, `adjust_inventory_tx`), Realtime publication, and initial seed data.
  - **Edge Functions (`supabase/functions/`)**:
    - `send-otp`: 2Factor.in SMS OTP with 60s resend cooldown, hourly rate limit, and HMAC-SHA256 hashing.
    - `verify-otp`: Brute-force protected OTP verification, customer registration, and Supabase Auth session issuance.
    - `create-cashfree-session`: Server-side Cashfree PG order & session creation.
    - `cashfree-webhook`: HMAC signature verification, idempotent webhook processing, and payment/order status updates.
    - `send-push-notification`: FCM v1 HTTP push notification dispatcher.
    - `manage-staff`: Super Admin only staff authorization & role management.

---

## 2. Setup & Configuration

### Step 1: Environment Variables
Copy `.env.example` to `.env` and fill in your public Supabase & Cashfree environment variables:
```bash
cp .env.example .env
```

### Step 2: Supabase Database & Edge Functions
```bash
npx supabase link --project-ref <your-project-ref>
npx supabase db push
npx supabase secrets set \
  TWOFACTOR_API_KEY=<key> \
  OTP_HMAC_SECRET=<32-byte-hex> \
  CASHFREE_APP_ID=<app-id> \
  CASHFREE_SECRET_KEY=<secret-key> \
  CASHFREE_WEBHOOK_SECRET=<webhook-secret> \
  FCM_PROJECT_ID=<project-id> \
  FCM_CLIENT_EMAIL=<client-email> \
  FCM_PRIVATE_KEY="<private-key>"
npx supabase functions deploy send-otp verify-otp create-cashfree-session cashfree-webhook send-push-notification manage-staff
```

### Step 3: Brand Logo & Firebase Config
- Place the exact original Malik Dairy logo at `assets/malik-dairy-logo.png` and reference it in `src/components/ui/BrandLogo.tsx` and `app.json`.
- For Android FCM push notifications, place your `google-services.json` in the project root and add `"googleServicesFile": "./google-services.json"` under `expo.android` in `app.json`.

---

## 3. Running & Building Android APK / AAB

Because this app uses native modules (`react-native-cashfree-pg-sdk`, `expo-location` foreground service, `expo-secure-store`), use an **Expo Development Build** or **EAS Build** (not Expo Go):

```bash
# Install dependencies
npm install

# Typecheck
npx tsc --noEmit

# Local Android Development Build (requires Android SDK)
npx expo prebuild --platform android
npx expo run:android

# Cloud APK / AAB Build via EAS
npx eas-cli@latest build --platform android --profile preview   # APK
npx eas-cli@latest build --platform android --profile production # AAB for Play Store
```
