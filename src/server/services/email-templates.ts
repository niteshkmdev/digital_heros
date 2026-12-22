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

export function authEmail(kind: AuthEmailKind, name: string, url: string) {
  const c = COPY[kind];
  const hi = `Hi ${name.trim() || 'there'},`;
  const html = `<!doctype html>
<html><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#171e2f">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px">
      <tr><td style="padding:28px 28px 8px;font-size:20px;font-weight:bold;letter-spacing:.5px">PressHouse</td></tr>
      <tr><td style="padding:8px 28px;font-size:15px;line-height:1.55">
        <p style="margin:0 0 12px">${escape(hi)}</p>
        <p style="margin:0 0 20px">${escape(c.lead)}</p>
        <p style="margin:0 0 20px"><a href="${escape(url)}" style="display:inline-block;background:#c40f5e;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold">${escape(c.button)}</a></p>
        <p style="margin:0 0 8px;font-size:13px;color:#4a5368">${escape(c.note)}</p>
        <p style="margin:0 0 24px;font-size:12px;color:#4a5368;word-break:break-all">Button not working? Open this link: ${escape(url)}</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
  const text = `${hi}\n\n${c.lead}\n\n${c.button}: ${url}\n\n${c.note}\n\nPressHouse`;
  return { subject: c.subject, html, text };
}
