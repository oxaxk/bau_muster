import type { VercelRequest, VercelResponse } from '@vercel/node';
import nodemailer from 'nodemailer';

function escapeHtml(input: string) {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clampText(value: unknown, max: number) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'METHOD_NOT_ALLOWED' });
  }

  const { consent } = req.body || {};
  const name = clampText(req.body?.name, 120);
  const email = clampText(req.body?.email, 180);
  const service = clampText(req.body?.service, 160);
  const date = clampText(req.body?.date, 80);
  const message = clampText(req.body?.message, 5000);

  // Grundvalidierung
  if (
    !name ||
    !email ||
    !message
  ) {
    return res.status(400).json({ ok: false, error: 'MISSING_FIELDS' });
  }

  if (consent !== true) {
    return res.status(400).json({ ok: false, error: 'CONSENT_REQUIRED' });
  }

  // E-Mail-Format grob prüfen
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ ok: false, error: 'INVALID_EMAIL' });
  }

  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_SECURE,
    SMTP_USER,
    SMTP_PASS,
    CONTACT_RECIPIENT,
  } = process.env;

  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS || !CONTACT_RECIPIENT) {
    return res.status(500).json({ ok: false, error: 'SMTP_NOT_CONFIGURED' });
  }

  try {
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT || 587),
      secure: SMTP_SECURE === 'true',
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS,
      },
    });

    const safeName = escapeHtml(name);
    const safeEmail = escapeHtml(email);
    const safeService = escapeHtml(service || 'Allgemeine Anfrage');
    const safeDate = escapeHtml(date || '-');
    const safeMessage = escapeHtml(message);

    await transporter.sendMail({
      from: `"KIRAL BAU – Website" <${SMTP_USER}>`,
      to: CONTACT_RECIPIENT,
      replyTo: email || undefined,
      subject: `KIRAL BAU – neue Anfrage (${service || 'Allgemeine Anfrage'})`,
      text: [
        `Name: ${name}`,
        `E-Mail: ${email || '-'}`,
        `Leistung: ${service || '-'}`,
        `Wunschtermin: ${date || '-'}`,
        '',
        'Nachricht:',
        message || '-',
      ].join('\n'),
      html: `
        <div style="font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; line-height: 1.6; color: #0f172a; background:#f1f5f9; padding:24px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden;">
            <tr>
              <td style="background:#0f172a;color:#e5f2ff;padding:18px 24px;font-size:18px;font-weight:600;">
                Neue Anfrage über das Kontaktformular von KIRAL BAU – ${safeService}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 24px;">
                <p style="margin:0 0 12px 0;font-size:14px;color:#64748b;">Es wurde eine neue Anfrage über das Kontaktformular der KIRAL&nbsp;BAU Website gesendet:</p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px;">
                  <tr>
                    <td style="padding:6px 0;width:140px;font-weight:600;color:#0f172a;">Name</td>
                    <td style="padding:6px 0;color:#0f172a;">${safeName}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;width:140px;font-weight:600;color:#0f172a;">E-Mail</td>
                    <td style="padding:6px 0;"><a href="mailto:${safeEmail}" style="color:#2563eb;text-decoration:none;">${safeEmail || '-'}</a></td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;width:140px;font-weight:600;color:#0f172a;">Leistung</td>
                    <td style="padding:6px 0;color:#0f172a;">${safeService || '-'}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;width:140px;font-weight:600;color:#0f172a;">Wunschtermin</td>
                    <td style="padding:6px 0;color:#0f172a;">${safeDate}</td>
                  </tr>
                </table>

                <div style="margin-top:18px;padding-top:12px;border-top:1px solid #e2e8f0;">
                  <div style="font-weight:600;color:#0f172a;margin-bottom:6px;">Nachricht</div>
                  <div style="white-space:pre-line;color:#0f172a;font-size:14px;">${safeMessage}</div>
                </div>
              </td>
            </tr>
            <tr>
              <td style="background:#f8fafc;padding:12px 24px;font-size:11px;color:#94a3b8;">
                Diese E-Mail wurde automatisch vom Kontaktformular der KIRAL&nbsp;BAU Website gesendet. Bitte direkt per E-Mail antworten oder telefonisch zurückrufen.
              </td>
            </tr>
          </table>
        </div>
      `,
    });

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Kontaktformular Fehler:', error);
    return res.status(500).json({ ok: false, error: 'EMAIL_SEND_FAILED' });
  }
}
