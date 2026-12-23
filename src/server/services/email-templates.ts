/**
 * Auth email content. Plain HTML with inline styles, because email clients ignore
 * stylesheets. Kept free of server-only imports so it can be unit tested.
 * Hex colours here are deliberate: emails cannot read the app's CSS tokens.
 */
export type AuthEmailKind = 'verify' | 'reset' | 'invite';

const COPY: Record<AuthEmailKind, { subject: string; lead: string; button: string; note: string }> = {
  verify: {
    subject: 'Confirm your email for PressHouse',
    lead: 'Thanks for signing up. Confirm this is your email address so we can send you proofs and order updates.',
    button: 'Confirm email',
    note: 'The link works for 1 hour. If you did not create an account, ignore this email.',
  },
  reset: {
    subject: 'Reset your PressHouse password',
    lead: 'Someone asked to reset the password for this account. Choose a new one with the button below.',
    button: 'Choose a new password',
    note: 'The link works for 1 hour and only once. If you did not ask for this, ignore this email; your password stays the same.',
  },
  invite: {
    subject: 'You have been invited to PressHouse',
    lead: 'An account has been created for you. Choose a password to sign in.',
    button: 'Set your password',
    note: 'The link works for 3 days and only once. After that, use "Forgot password" on the sign-in page.',
  },
};

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The one HTML shell for every email: brand line, body, optional button, notes. */
function shell(o: { greeting?: string; paragraphs: string[]; lines?: string[]; button?: { label: string; url: string }; note?: string }) {
  const list = o.lines?.length
    ? `<ul style="margin:0 0 20px;padding-left:20px">${o.lines.map((l) => `<li style="margin:0 0 6px">${escape(l)}</li>`).join('')}</ul>`
    : '';
  const button = o.button
    ? `<p style="margin:0 0 20px"><a href="${escape(o.button.url)}" style="display:inline-block;background:#c40f5e;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold">${escape(o.button.label)}</a></p>`
    : '';
  const html = `<!doctype html>
<html><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#171e2f">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px">
      <tr><td style="padding:28px 28px 8px;font-size:20px;font-weight:bold;letter-spacing:.5px">PressHouse</td></tr>
      <tr><td style="padding:8px 28px;font-size:15px;line-height:1.55">
        ${o.greeting ? `<p style="margin:0 0 12px">${escape(o.greeting)}</p>` : ''}
        ${o.paragraphs.map((p) => `<p style="margin:0 0 16px">${escape(p)}</p>`).join('\n        ')}
        ${list}
        ${button}
        ${o.note ? `<p style="margin:0 0 8px;font-size:13px;color:#4a5368">${escape(o.note)}</p>` : ''}
        ${o.button ? `<p style="margin:0 0 24px;font-size:12px;color:#4a5368;word-break:break-all">Button not working? Open this link: ${escape(o.button.url)}</p>` : ''}
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
  const text = [
    o.greeting,
    ...o.paragraphs,
    ...(o.lines ?? []).map((l) => `- ${l}`),
    o.button ? `${o.button.label}: ${o.button.url}` : null,
    o.note,
    'PressHouse',
  ]
    .filter((x): x is string => Boolean(x))
    .join('\n\n');
  return { html, text };
}

export function authEmail(kind: AuthEmailKind, name: string, url: string) {
  const c = COPY[kind];
  const body = shell({ greeting: `Hi ${name.trim() || 'there'},`, paragraphs: [c.lead], button: { label: c.button, url }, note: c.note });
  return { subject: c.subject, ...body };
}

/* ---------- notification emails (D91, D92) ---------- */

export type CustomerKind = 'order_paid' | 'proof_ready' | 'job_production' | 'job_completed' | 'job_on_hold' | 'job_cancelled';
export type StaffKind = 'staff_new_order' | 'staff_approved' | 'staff_changes' | 'staff_mismatch';
export type NoticeKind = CustomerKind | StaffKind;

/** What a notice needs. Only the fields a kind uses have to be set. */
export type NoticeData = {
  name: string;
  orderNumber: string;
  jobNumber?: string;
  product?: string;
  qty?: number;
  /** already formatted, for example "₹1,870.30" */
  total?: string;
  jobs?: { jobNumber: string; product: string; qty: number }[];
  version?: number;
  reason?: string | null;
  /** the customer's message when they ask for changes */
  message?: string | null;
  customer?: string;
  /** what the gateway reported, when it is not what the order asked for */
  received?: string;
  url: string;
};

const job = (d: NoticeData) => `${d.jobNumber}${d.product ? `, ${d.product}` : ''}`;
const hi = (d: NoticeData) => `Hi ${d.name.trim() || 'there'},`;

/** The wording of every notification. Pure, so it can be unit tested. */
export function noticeEmail(kind: NoticeKind, d: NoticeData) {
  switch (kind) {
    case 'order_paid':
      return {
        subject: `Order ${d.orderNumber} confirmed`,
        ...shell({
          greeting: hi(d),
          paragraphs: [`Thanks, we have your payment${d.total ? ` of ${d.total}` : ''} for order ${d.orderNumber}. Each item below is its own job.`],
          lines: (d.jobs ?? []).map((j) => `${j.jobNumber}: ${j.product} × ${j.qty}`),
          button: { label: 'View your order', url: d.url },
          note: 'Your invoice is on the order page. We will email you when each proof is ready to check.',
        }),
      };
    case 'proof_ready':
      return {
        subject: `Proof ready for ${d.jobNumber}`,
        ...shell({
          greeting: hi(d),
          paragraphs: [
            `The proof${d.version && d.version > 1 ? ` (version ${d.version})` : ''} for ${job(d)} is ready. Please check it carefully and approve it, or tell us what to change. We only start printing after you approve.`,
          ],
          button: { label: 'Check your proof', url: d.url },
        }),
      };
    case 'job_production':
      return {
        subject: `${d.jobNumber} is in production`,
        ...shell({
          greeting: hi(d),
          paragraphs: [`Your proof for ${job(d)} is approved and the job is now in production.`],
          button: { label: 'View your order', url: d.url },
        }),
      };
    case 'job_completed':
      return {
        subject: `${d.jobNumber} is complete`,
        ...shell({
          greeting: hi(d),
          paragraphs: [`Good news: ${job(d)} is complete.`],
          button: { label: 'View your order', url: d.url },
          note: 'Thank you for ordering with PressHouse.',
        }),
      };
    case 'job_on_hold':
      return {
        subject: `${d.jobNumber} is on hold`,
        ...shell({
          greeting: hi(d),
          paragraphs: [
            `We have put ${job(d)} on hold.${d.reason ? ` Reason: ${d.reason}` : ''}`,
            'We will be in touch, or reply to this email if you have questions.',
          ],
          button: { label: 'View your order', url: d.url },
        }),
      };
    case 'job_cancelled':
      return {
        subject: `${d.jobNumber} was cancelled`,
        ...shell({
          greeting: hi(d),
          paragraphs: [
            `${job(d)} was cancelled.${d.reason ? ` Reason: ${d.reason}` : ''}`,
            'If you did not expect this, reply to this email and we will help.',
          ],
          button: { label: 'View your order', url: d.url },
        }),
      };
    case 'staff_new_order':
      return {
        subject: `New order ${d.orderNumber}${d.total ? ` (${d.total})` : ''}`,
        ...shell({
          paragraphs: [`${d.customer ?? 'A customer'} paid for order ${d.orderNumber}.`],
          lines: (d.jobs ?? []).map((j) => `${j.jobNumber}: ${j.product} × ${j.qty}`),
          button: { label: 'Open jobs', url: d.url },
        }),
      };
    case 'staff_mismatch':
      return {
        subject: `Payment mismatch on order ${d.orderNumber}`,
        ...shell({
          paragraphs: [
            `A payment from ${d.customer ?? 'a customer'} does not match order ${d.orderNumber}. The order asked for ${d.total}; the gateway reported ${d.received}.`,
            'The order was not marked paid. Check the payment in Razorpay, then refund it or contact the customer.',
          ],
          button: { label: 'Open the dashboard', url: d.url },
        }),
      };
    case 'staff_approved':
      return {
        subject: `${d.jobNumber}: proof v${d.version} approved`,
        ...shell({
          paragraphs: [`${d.customer ?? 'The customer'} approved proof v${d.version} for ${job(d)}. Production files are unlocked.`],
          button: { label: 'Open the job', url: d.url },
        }),
      };
    case 'staff_changes':
      return {
        subject: `${d.jobNumber}: changes requested on v${d.version}`,
        ...shell({
          paragraphs: [`${d.customer ?? 'The customer'} asked for changes on proof v${d.version} for ${job(d)}.`, `Their message: ${d.message ?? ''}`],
          button: { label: 'Open the job', url: d.url },
        }),
      };
  }
}
