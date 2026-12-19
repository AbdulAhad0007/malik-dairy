import { CFPaymentGatewayService } from 'react-native-cashfree-pg-sdk';
import { CFEnvironment, CFSession } from 'cashfree-pg-api-contract';
import { supabase } from '../lib/supabase';
import { ENV } from '../config/env';

export interface CashfreeCheckoutCallbacks {
  onVerify: (cfOrderId: string) => void;
  onError: (message: string, cfOrderId?: string) => void;
}

/**
 * Initiates Cashfree Checkout via backend-created payment_session_id.
 * IMPORTANT: Never marks order Paid on client return — backend webhook verifies signature & payment status.
 */
export async function launchCashfreeCheckout(
  orderId: string,
  callbacks: CashfreeCheckoutCallbacks
): Promise<void> {
  const { data, error } = await supabase.functions.invoke('create-cashfree-session', {
    body: { order_id: orderId },
  });

  if (error || data?.error || !data?.payment_session_id) {
    callbacks.onError(data?.error ?? error?.message ?? 'Unable to initialize Cashfree checkout.');
    return;
  }

  const env =
    (data.environment ?? ENV.CASHFREE_ENV) === 'PRODUCTION'
      ? CFEnvironment.PRODUCTION
      : CFEnvironment.SANDBOX;

  const session = new CFSession(data.payment_session_id, data.cf_order_id, env);

  if (!CFPaymentGatewayService || typeof CFPaymentGatewayService.doWebPayment !== 'function') {
    callbacks.onError(
      'Cashfree native checkout requires an Android Development Build (not Expo Go).'
    );
    return;
  }

  CFPaymentGatewayService.setCallback({
    onVerify: (cfOrderId: string) => {
      callbacks.onVerify(cfOrderId);
    },
    onError: (cfError: any, cfOrderId: string) => {
      callbacks.onError(cfError?.message ?? 'Payment cancelled or failed', cfOrderId);
    },
  });

  CFPaymentGatewayService.doWebPayment(session);
}
