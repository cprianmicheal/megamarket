import nodemailer from 'nodemailer';
import type { DatabaseSync } from 'node:sqlite';

export interface EmailSendResult {
  status: 'sent' | 'failed' | 'not_configured';
  logId: string;
  provider?: 'smtp' | 'resend';
  error?: string;
}

export interface EmailProviderConfig {
  smtpConfigured: boolean;
  resendConfigured: boolean;
  anyConfigured: boolean;
  fromAddress: string;
}

export function getEmailProviderConfig(): EmailProviderConfig {
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const smtpConfigured = Boolean(smtpHost && smtpUser && smtpPass);
  const resendConfigured = Boolean((process.env.RESEND_API_KEY || '').trim());
  const rawFrom =
    (process.env.SMTP_FROM || '').trim() ||
    (process.env.EMAIL_FROM || '').trim() ||
    (smtpUser ? `MEGA STORE <${smtpUser}>` : 'MEGA STORE <noreply@megastore.com>');
  return {
    smtpConfigured,
    resendConfigured,
    anyConfigured: smtpConfigured || resendConfigured,
    fromAddress: rawFrom,
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildMegaStoreEmailHtml(params: {
  heading: string;
  bodyLines: string[];
  ctaLabel?: string;
  ctaUrl?: string;
  highlightBox?: string;
  imageUrl?: string;
  unsubscribeUrl?: string;
}): string {
  const safeLines = params.bodyLines
    .map(
      (line) =>
        `<p style="margin:0 0 14px;color:#172033;font-size:15px;line-height:1.6;">${escapeHtml(line)}</p>`
    )
    .join('');

  const bannerHtml =
    params.imageUrl && /^https?:\/\//i.test(params.imageUrl)
      ? `<div style="margin:0 0 18px;border-radius:12px;overflow:hidden;border:1px solid #E2E8F0;"><img src="${escapeHtml(params.imageUrl)}" alt="Mega Store" style="display:block;width:100%;max-height:240px;object-fit:cover;" /></div>`
      : '';

  const highlightHtml = params.highlightBox
    ? `<div style="margin:20px 0;padding:16px 20px;background:#F4F6F9;border:2px solid #F58220;border-radius:12px;color:#102B50;font-family:'JetBrains Mono',Consolas,monospace;font-size:18px;font-weight:800;letter-spacing:0.06em;text-align:center;">${escapeHtml(params.highlightBox)}</div>`
    : '';

  const ctaHtml =
    params.ctaLabel && params.ctaUrl
      ? `<div style="margin:24px 0 8px;text-align:center;"><a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;padding:13px 28px;background:#F58220;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;border-radius:10px;">${escapeHtml(params.ctaLabel)}</a></div>`
      : '';

  const unsubHtml = params.unsubscribeUrl
    ? `<p style="margin:8px 0 0;font-size:11px;color:#94A3B8;"><a href="${escapeHtml(params.unsubscribeUrl)}" style="color:#F58220;text-decoration:underline;">Unsubscribe from promotional alerts</a></p>`
    : '';

  return `
    <!doctype html>
    <html>
    <body style="margin:0;padding:0;background:#F4F6F9;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
      <div style="background:#F4F6F9;padding:28px 14px;">
        <div style="max-width:580px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;box-shadow:0 8px 24px rgba(16,43,80,0.08);">
          <div style="background:#102B50;padding:20px 26px;border-bottom:4px solid #F58220;">
            <div style="font-size:22px;font-weight:800;letter-spacing:-0.02em;color:#FFFFFF;">
              MEGA <span style="color:#F58220;">STORE</span>
            </div>
            <div style="font-size:12px;color:#CBD5E1;margin-top:3px;">Shop Smart. Live Better.</div>
          </div>
          <div style="padding:28px 26px;">
            <h1 style="margin:0 0 16px;color:#102B50;font-size:21px;font-weight:800;line-height:1.25;">${escapeHtml(params.heading)}</h1>
            ${bannerHtml}
            ${safeLines}
            ${highlightHtml}
            ${ctaHtml}
          </div>
          <div style="padding:16px 26px;background:#102B50;color:#CBD5E1;font-size:11px;text-align:center;">
            <p style="margin:0;">MEGA STORE Marketplace · Lokoja &amp; Kogi State Delivery Network</p>
            ${unsubHtml}
          </div>
        </div>
      </div>
    </body>
    </html>
  `;
}

async function sendViaSmtp(to: string, subject: string, html: string, from: string): Promise<string> {
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === 'true'
      : port === 465;
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  const info = await transporter.sendMail({
    from: from.includes('<') ? from : `MEGA STORE <${from}>`,
    to,
    subject,
    html,
  });
  return info.messageId || '';
}

async function sendViaResend(to: string, subject: string, html: string, from: string): Promise<string> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html,
    }),
  });
  if (!resp.ok) {
    const errBody = await resp.text();
    throw new Error(`Resend HTTP ${resp.status}: ${errBody.slice(0, 220)}`);
  }
  const data = (await resp.json().catch(() => ({}))) as { id?: string };
  return data.id || '';
}

export async function dispatchTransactionalEmail(
  db: DatabaseSync,
  payload: {
    to: string;
    subject: string;
    template: string;
    html: string;
    isPromotional?: boolean;
  }
): Promise<EmailSendResult> {
  const cfg = getEmailProviderConfig();
  const logId = `eml-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
  const now = new Date().toISOString();

  // Check promotional opt-out
  if (payload.isPromotional) {
    const optedOut = db
      .prepare('SELECT email_opt_out FROM users WHERE LOWER(email) = LOWER(?)')
      .get(payload.to) as { email_opt_out: number } | undefined;
    if (optedOut?.email_opt_out) {
      db.prepare(
        `INSERT INTO email_logs (id, recipient, subject, template, status, error_message, html_body, created_at)
         VALUES (?, ?, ?, ?, 'skipped_opt_out', 'Recipient unsubscribed from promotional emails', ?, ?)`
      ).run(logId, payload.to, payload.subject, payload.template, payload.html, now);
      return { status: 'failed', logId, error: 'Recipient unsubscribed from promotional emails.' };
    }
  }

  if (!cfg.anyConfigured) {
    const errMsg = 'Email server not configured. Set SMTP_HOST/SMTP_USER/SMTP_PASS or RESEND_API_KEY in secrets.';
    db.prepare(
      `INSERT INTO email_logs (id, recipient, subject, template, status, error_message, html_body, created_at)
       VALUES (?, ?, ?, ?, 'not_configured', ?, ?, ?)`
    ).run(logId, payload.to, payload.subject, payload.template, errMsg, payload.html, now);

    return { status: 'not_configured', logId, error: errMsg };
  }

  try {
    let provider: 'smtp' | 'resend' = 'smtp';
    if (cfg.smtpConfigured) {
      await sendViaSmtp(payload.to, payload.subject, payload.html, cfg.fromAddress);
    } else {
      provider = 'resend';
      await sendViaResend(payload.to, payload.subject, payload.html, cfg.fromAddress);
    }

    db.prepare(
      `INSERT INTO email_logs (id, recipient, subject, template, status, error_message, html_body, created_at)
       VALUES (?, ?, ?, ?, 'sent', '', ?, ?)`
    ).run(logId, payload.to, payload.subject, payload.template, payload.html, now);

    return { status: 'sent', logId, provider };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'SMTP/Email transport error';
    db.prepare(
      `INSERT INTO email_logs (id, recipient, subject, template, status, error_message, html_body, created_at)
       VALUES (?, ?, ?, ?, 'failed', ?, ?, ?)`
    ).run(logId, payload.to, payload.subject, payload.template, errMsg, payload.html, now);
    return { status: 'failed', logId, error: errMsg };
  }
}

export function enqueueEmail(
  db: DatabaseSync,
  payload: {
    to: string;
    userId?: string;
    subject: string;
    template: string;
    html: string;
    campaignId?: string;
    isPromotional?: boolean;
  }
): string {
  const id = `eq-${Date.now()}-${Math.floor(Math.random() * 99999)}`;
  db.prepare(
    `INSERT INTO email_queue (id, recipient_email, user_id, subject, template, html_body, campaign_id, is_promotional, status, retry_count, max_retries, next_retry_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'queued', 0, 3, ?, ?)`
  ).run(
    id,
    payload.to,
    payload.userId || null,
    payload.subject,
    payload.template,
    payload.html,
    payload.campaignId || null,
    payload.isPromotional ? 1 : 0,
    Date.now(),
    new Date().toISOString()
  );
  return id;
}

export async function processEmailQueueBatch(db: DatabaseSync, batchSize = 15): Promise<{ processed: number; sent: number; failed: number }> {
  const nowMs = Date.now();
  const rows = db
    .prepare(
      `SELECT * FROM email_queue
       WHERE status = 'queued' AND next_retry_at <= ?
       ORDER BY created_at ASC LIMIT ?`
    )
    .all(nowMs, batchSize) as Array<Record<string, unknown>>;

  let sent = 0;
  let failed = 0;

  for (const row of rows) {
    const qId = String(row.id);
    const res = await dispatchTransactionalEmail(db, {
      to: String(row.recipient_email),
      subject: String(row.subject),
      template: String(row.template),
      html: String(row.html_body),
      isPromotional: Boolean(row.is_promotional),
    });

    if (res.status === 'sent') {
      sent += 1;
      db.prepare("UPDATE email_queue SET status = 'sent', sent_at = ?, last_error = '' WHERE id = ?").run(
        new Date().toISOString(),
        qId
      );
      if (row.campaign_id) {
        db.prepare('UPDATE email_campaigns SET sent_count = sent_count + 1 WHERE id = ?').run(String(row.campaign_id));
      }
    } else if (res.status === 'not_configured') {
      failed += 1;
      db.prepare("UPDATE email_queue SET status = 'not_configured', last_error = ? WHERE id = ?").run(
        res.error || 'Email transport not configured',
        qId
      );
    } else {
      const nextRetryCount = Number(row.retry_count || 0) + 1;
      const maxRetries = Number(row.max_retries || 3);
      if (nextRetryCount >= maxRetries) {
        failed += 1;
        db.prepare("UPDATE email_queue SET status = 'failed', retry_count = ?, last_error = ? WHERE id = ?").run(
          nextRetryCount,
          res.error || 'Delivery failed after retries',
          qId
        );
        if (row.campaign_id) {
          db.prepare('UPDATE email_campaigns SET failed_count = failed_count + 1 WHERE id = ?').run(String(row.campaign_id));
        }
      } else {
        const backoffMs = nextRetryCount * 60 * 1000;
        db.prepare("UPDATE email_queue SET retry_count = ?, next_retry_at = ?, last_error = ? WHERE id = ?").run(
          nextRetryCount,
          Date.now() + backoffMs,
          res.error || 'Temporary delivery error',
          qId
        );
      }
    }
  }

  return { processed: rows.length, sent, failed };
}

export async function retryEmailLog(db: DatabaseSync, logId: string): Promise<EmailSendResult> {
  const row = db
    .prepare('SELECT id, recipient, subject, template, html_body FROM email_logs WHERE id = ?')
    .get(logId) as
    | { id: string; recipient: string; subject: string; template: string; html_body: string }
    | undefined;

  if (!row) {
    return { status: 'failed', logId, error: 'Email log record not found.' };
  }

  return dispatchTransactionalEmail(db, {
    to: row.recipient,
    subject: row.subject,
    template: `${row.template}_retry`,
    html: row.html_body,
  });
}
