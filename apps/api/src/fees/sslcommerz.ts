import {
  BadGatewayException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PaymentCheckout } from '@repo/db';
import { z } from 'zod';

const confirmation = z.object({
  tran_id: z.string().regex(/^[a-f0-9]{30}$/),
  val_id: z.string().trim().min(1).max(50),
  status: z.enum(['VALID', 'VALIDATED']),
  amount: z
    .union([z.number(), z.string()])
    .transform(String)
    .pipe(z.string().regex(/^\d{1,10}(\.\d{1,2})?$/)),
  currency: z.literal('BDT'),
  value_a: z.string().optional(),
  value_b: z.string().optional(),
});

export function parseNotification(body: unknown) {
  const result = confirmation.safeParse(body);
  if (!result.success) throw new BadRequestException('Invalid payment notification');
  return result.data;
}

export function gateway(config: ConfigService) {
  const storeId = config.get<string>('SSLCOMMERZ_STORE_ID')?.trim();
  const storePass = config.get<string>('SSLCOMMERZ_STORE_PASSWORD')?.trim();
  const live = config.get<string>('SSLCOMMERZ_IS_LIVE') === 'true';
  if (!live && config.get<string>('NODE_ENV') === 'production') {
    throw new ServiceUnavailableException('Sandbox payments are disabled in production');
  }
  if (
    !storeId ||
    !storePass ||
    storeId === 'sandbox_store_id' ||
    storePass === 'sandbox_store_passwd'
  ) {
    throw new ServiceUnavailableException('Online payments are not configured');
  }
  return {
    storeId,
    storePass,
    live,
    origin: live ? 'https://securepay.sslcommerz.com' : 'https://sandbox.sslcommerz.com',
  };
}

async function providerRequest(url: URL, body?: URLSearchParams): Promise<unknown> {
  try {
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error();
    return await response.json();
  } catch {
    // The validation URL contains credentials. Never propagate fetch errors or the URL.
    throw new ServiceUnavailableException('Payment gateway unavailable');
  }
}

export async function initialize(origin: string, params: URLSearchParams) {
  const data = await providerRequest(new URL('/gwprocess/v4/api.php', origin), params);
  const result = z
    .object({ status: z.literal('SUCCESS'), GatewayPageURL: z.string().url() })
    .safeParse(data);
  if (!result.success) throw new BadGatewayException('Payment session unavailable');
  const url = new URL(result.data.GatewayPageURL);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.sslcommerz.com')) {
    throw new BadGatewayException('Invalid payment destination');
  }
  return url.href;
}

export async function verifyPayment(
  config: ConfigService,
  checkout: PaymentCheckout,
  notification: ReturnType<typeof parseNotification>,
) {
  const { storeId, storePass, live, origin } = gateway(config);
  const matches = (data: z.infer<typeof confirmation>) =>
    data.tran_id === checkout.tranId &&
    data.val_id === notification.val_id &&
    data.currency === checkout.currency &&
    checkout.amount.equals(data.amount) &&
    (data.value_a === undefined || data.value_a === checkout.tenantId) &&
    (data.value_b === undefined || data.value_b === checkout.invoiceId);

  if (storeId !== checkout.storeId || live !== checkout.live || !matches(notification)) {
    throw new BadRequestException('Payment does not match checkout');
  }
  const url = new URL('/validator/api/validationserverAPI.php', origin);
  url.search = new URLSearchParams({
    store_id: storeId,
    store_passwd: storePass,
    val_id: notification.val_id,
    format: 'json',
  }).toString();
  const verified = confirmation
    .extend({
      risk_level: z.union([z.literal('0'), z.literal(0)]),
      currency_type: z.literal('BDT').optional(),
    })
    .safeParse(await providerRequest(url));
  if (!verified.success || !matches(verified.data)) {
    throw new BadRequestException('Payment verification failed');
  }
}
