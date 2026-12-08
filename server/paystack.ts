import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export interface PaystackInitResponse {
  configured: boolean;
  authorizationUrl?: string;
  accessCode?: string;
  reference: string;
  error?: string;
}

export interface PaystackVerifyResponse {
  configured: boolean;
  verified: boolean;
  status: string;
  amountMajor?: number;
  feesMajor?: number;
  currency?: string;
  channel?: string;
  error?: string;
}

export interface PaystackTransferResponse {
  configured: boolean;
  initiated: boolean;
  transferCode?: string;
  reference?: string;
  recipientCode?: string;
  status?: string;
  error?: string;
}

export function isPaystackConfigured(): boolean {
  return Boolean((process.env.PAYSTACK_SECRET_KEY || '').trim());
}

export function verifyPaystackWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
  const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (!secretKey || !signatureHeader) return false;
  const expected = crypto.createHmac('sha512', secretKey).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function estimatePaystackProcessorFee(amountMajor: number): number {
  if (amountMajor <= 0) return 0;
  // Standard Paystack online card/transfer fee estimate (1.5% + flat surcharge) kept strictly separate from Mega Store fees
  return Number((amountMajor * 0.015).toFixed(2));
}

export async function initializePaystackPayment(params: {
  email: string;
  amountUsdOrMajor: number;
  reference: string;
  callbackUrl: string;
  currency?: string;
  metadata?: Record<string, unknown>;
}): Promise<PaystackInitResponse> {
  const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (!secretKey) {
    return {
      configured: false,
      reference: params.reference,
      error: 'PAYSTACK_SECRET_KEY is not configured in environment secrets.',
    };
  }

  const amountMinor = Math.round(params.amountUsdOrMajor * 100);

  try {
    const payload: Record<string, unknown> = {
      email: params.email,
      amount: amountMinor,
      reference: params.reference,
      callback_url: params.callbackUrl,
      metadata: params.metadata || {},
    };
    const currencyUpper = (params.currency || 'NGN').toUpperCase();
    if (['NGN', 'USD', 'GHS', 'ZAR', 'KES'].includes(currencyUpper)) {
      payload.currency = currencyUpper;
    }

    const resp = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const json = (await resp.json()) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url: string; access_code: string; reference: string };
    };

    if (!resp.ok || !json.status || !json.data) {
      return {
        configured: true,
        reference: params.reference,
        error: json.message || `Paystack error HTTP ${resp.status}`,
      };
    }

    return {
      configured: true,
      authorizationUrl: json.data.authorization_url,
      accessCode: json.data.access_code,
      reference: json.data.reference,
    };
  } catch (err) {
    return {
      configured: true,
      reference: params.reference,
      error: err instanceof Error ? err.message : 'Unable to reach Paystack.',
    };
  }
}

export async function verifyPaystackPayment(
  reference: string,
  expectedMinAmountMajor: number
): Promise<PaystackVerifyResponse> {
  const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (!secretKey) {
    return {
      configured: false,
      verified: false,
      status: 'not_configured',
      error: 'PAYSTACK_SECRET_KEY is not configured in environment secrets.',
    };
  }

  try {
    const resp = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: {
          Authorization: `Bearer ${secretKey}`,
        },
      }
    );

    const json = (await resp.json()) as {
      status?: boolean;
      message?: string;
      data?: {
        status: string;
        amount: number;
        fees?: number;
        currency: string;
        channel?: string;
      };
    };

    if (!resp.ok || !json.status || !json.data) {
      return {
        configured: true,
        verified: false,
        status: 'failed',
        error: json.message || `Paystack verification failed (${resp.status})`,
      };
    }

    const paidMajor = Number((json.data.amount / 100).toFixed(2));
    const feesMajor = typeof json.data.fees === 'number' ? Number((json.data.fees / 100).toFixed(2)) : estimatePaystackProcessorFee(paidMajor);
    const isPaid = json.data.status === 'success' && paidMajor + 0.01 >= expectedMinAmountMajor;

    return {
      configured: true,
      verified: isPaid,
      status: json.data.status,
      amountMajor: paidMajor,
      feesMajor,
      currency: json.data.currency,
      channel: json.data.channel,
      error: isPaid ? undefined : `Payment status: ${json.data.status}`,
    };
  } catch (err) {
    return {
      configured: true,
      verified: false,
      status: 'error',
      error: err instanceof Error ? err.message : 'Network error verifying Paystack payment.',
    };
  }
}

export async function refundPaystackPayment(
  reference: string,
  amountMajor?: number
): Promise<{ configured: boolean; refunded: boolean; error?: string }> {
  const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (!secretKey) {
    return {
      configured: false,
      refunded: false,
      error: 'PAYSTACK_SECRET_KEY is not configured in environment secrets.',
    };
  }

  try {
    const body: Record<string, unknown> = { transaction: reference };
    if (amountMajor && amountMajor > 0) {
      body.amount = Math.round(amountMajor * 100);
    }

    const resp = await fetch('https://api.paystack.co/refund', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const json = (await resp.json()) as { status?: boolean; message?: string };
    if (!resp.ok || !json.status) {
      return { configured: true, refunded: false, error: json.message || 'Refund declined by Paystack.' };
    }
    return { configured: true, refunded: true };
  } catch (err) {
    return {
      configured: true,
      refunded: false,
      error: err instanceof Error ? err.message : 'Refund request failed.',
    };
  }
}

export async function initiatePaystackPayoutTransfer(params: {
  accountName: string;
  accountNumber: string;
  bankCode: string;
  amountMajor: number;
  reference: string;
  reason: string;
  currency?: string;
}): Promise<PaystackTransferResponse> {
  const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (!secretKey) {
    return {
      configured: false,
      initiated: false,
      error: 'PAYSTACK_SECRET_KEY is not configured in environment secrets.',
    };
  }

  try {
    // 1. Create transfer recipient
    const recResp = await fetch('https://api.paystack.co/transferrecipient', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'nuban',
        name: params.accountName,
        account_number: params.accountNumber,
        bank_code: params.bankCode,
        currency: (params.currency || 'NGN').toUpperCase(),
      }),
    });

    const recJson = (await recResp.json()) as {
      status?: boolean;
      message?: string;
      data?: { recipient_code: string };
    };

    if (!recResp.ok || !recJson.status || !recJson.data?.recipient_code) {
      return {
        configured: true,
        initiated: false,
        error: recJson.message || 'Unable to register Paystack transfer recipient.',
      };
    }

    const recipientCode = recJson.data.recipient_code;

    // 2. Initiate transfer
    const trfResp = await fetch('https://api.paystack.co/transfer', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        source: 'balance',
        amount: Math.round(params.amountMajor * 100),
        recipient: recipientCode,
        reference: params.reference,
        reason: params.reason,
      }),
    });

    const trfJson = (await trfResp.json()) as {
      status?: boolean;
      message?: string;
      data?: { transfer_code?: string; status?: string; reference?: string };
    };

    if (!trfResp.ok || !trfJson.status || !trfJson.data) {
      return {
        configured: true,
        initiated: false,
        recipientCode,
        error: trfJson.message || 'Paystack transfer initiation failed.',
      };
    }

    return {
      configured: true,
      initiated: true,
      recipientCode,
      transferCode: trfJson.data.transfer_code,
      reference: trfJson.data.reference || params.reference,
      status: trfJson.data.status || 'pending',
    };
  } catch (err) {
    return {
      configured: true,
      initiated: false,
      error: err instanceof Error ? err.message : 'Paystack transfer error.',
    };
  }
}

export function recordIdempotentWebhookEvent(
  db: DatabaseSync,
  eventId: string,
  provider: string,
  eventType: string,
  reference: string
): boolean {
  const exists = db.prepare('SELECT event_id FROM webhook_events WHERE event_id = ?').get(eventId);
  if (exists) return false;
  db.prepare(
    'INSERT INTO webhook_events (event_id, provider, event_type, reference, processed_at) VALUES (?, ?, ?, ?, ?)'
  ).run(eventId, provider, eventType, reference, new Date().toISOString());
  return true;
}
