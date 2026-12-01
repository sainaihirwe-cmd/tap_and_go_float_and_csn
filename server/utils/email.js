const crypto = require('crypto');
const nodemailer = require('nodemailer');

function createInvitationToken() {
  const token = crypto.randomBytes(32).toString('hex');
  return {
    token,
    tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
  };
}

function ensureInvitationConfigured() {
  if ((!process.env.BREVO_API_KEY && (!process.env.EMAIL_USER || !process.env.EMAIL_PASS)) || !process.env.FRONTEND_URL) {
    throw Object.assign(
      new Error('Email invitations are not configured. Set EMAIL_USER, EMAIL_PASS, and FRONTEND_URL on the backend.'),
      { status: 503, expose: true }
    );
  }
}

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
  connectionTimeout: 8000,
  greetingTimeout: 8000,
  socketTimeout: 10000,
});

// Sends through Brevo's HTTPS API when BREVO_API_KEY is set (works on hosts that block SMTP, such as Render's free plan),
// otherwise falls back to Gmail SMTP.
async function sendViaBrevo({ to, subject, html }) {
  const sender = process.env.EMAIL_FROM || process.env.EMAIL_USER;
  if (!sender) throw new Error('Set EMAIL_FROM to a sender address verified in Brevo.');
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: 'Tap & Go', email: sender }, to: [{ email: to }], subject, htmlContent: html }),
    signal: AbortSignal.timeout(10000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Brevo rejected the email (${response.status}): ${data.message || 'unknown error'}`);
  return data;
}

async function sendEmail({ to, subject, html }) {
  try {
    if (process.env.BREVO_API_KEY) {
      const info = await sendViaBrevo({ to, subject, html });
      console.log('Email sent via Brevo:', info.messageId);
      return info;
    }
    const info = await transporter.sendMail({
      from: `"Tap & Go" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      html,
    });
    console.log('Email sent successfully:', info.messageId);
    return info;
  } catch (error) {
    console.error('Email sending failed:', error);
    throw error;
  }
}

// Non-blocking email sending - returns immediately, sends in background
function sendEmailAsync({ to, subject, html }) {
  sendEmail({ to, subject, html }).catch(err => console.error('Background email failed:', err.message));
}

async function sendStaffInvitation({ email, name, role, token }) {
  await sendStaffAccessEmail({
    email,
    name,
    role,
    token,
    mode: 'setup',
    subject: `Set up your Tap & Go ${role} account`,
    description: 'Your Tap & Go account is ready. Create your password using this one-time link:',
    action: 'Set up your account'
  });
}

async function sendStaffInvitationAsync({ email, name, role, token }) {
  sendStaffAccessEmailAsync({
    email,
    name,
    role,
    token,
    mode: 'setup',
    subject: `Set up your Tap & Go ${role} account`,
    description: 'Your Tap & Go account is ready. Create your password using this one-time link:',
    action: 'Set up your account'
  });
}

async function sendStaffPasswordReset({ email, name, role, token }) {
  await sendStaffAccessEmail({
    email,
    name,
    role,
    token,
    mode: 'reset',
    subject: `Reset your Tap & Go ${role} password`,
    description: 'An administrator requested a password reset for your Tap & Go account. Choose a new password using this one-time link:',
    action: 'Reset your password'
  });
}

async function sendStaffPasswordResetAsync({ email, name, role, token }) {
  sendStaffAccessEmailAsync({
    email,
    name,
    role,
    token,
    mode: 'reset',
    subject: `Reset your Tap & Go ${role} password`,
    description: 'An administrator requested a password reset for your Tap & Go account. Choose a new password using this one-time link:',
    action: 'Reset your password'
  });
}

async function sendStaffAccessEmail({ email, name, role, token, mode, subject, description, action }) {
  ensureInvitationConfigured();
  const frontendUrl = (process.env.FRONTEND_URL || '').replace(/\/$/, '');
  const setupUrl = `${frontendUrl}/#setupToken=${encodeURIComponent(token)}&mode=${mode}`;

  const html = `<p>Hello ${name || role},</p><p>${description}</p><p><strong>Login email:</strong> ${email}</p><p><a href="${setupUrl}">${action}</a></p><p>This one-time link expires in 24 hours. After choosing your password, sign in to the Tap & Go mobile app with the login email above. For your security, we never send passwords by email.</p><p>If you were not expecting this email, contact your administrator.</p>`;

  await sendEmail({ to: email, subject, html });
}

function sendStaffAccessEmailAsync({ email, name, role, token, mode, subject, description, action }) {
  ensureInvitationConfigured();
  const frontendUrl = (process.env.FRONTEND_URL || '').replace(/\/$/, '');
  const setupUrl = `${frontendUrl}/#setupToken=${encodeURIComponent(token)}&mode=${mode}`;

  const html = `<p>Hello ${name || role},</p><p>${description}</p><p><strong>Login email:</strong> ${email}</p><p><a href="${setupUrl}">${action}</a></p><p>This one-time link expires in 24 hours. After choosing your password, sign in to the Tap & Go mobile app with the login email above. For your security, we never send passwords by email.</p><p>If you were not expecting this email, contact your administrator.</p>`;

  sendEmailAsync({ to: email, subject, html });
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function generateTemporaryPassword() {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const all = upper + lower + digits;
  const pick = chars => chars[crypto.randomInt(chars.length)];
  const chars = [pick(upper), pick(lower), pick(digits)];
  while (chars.length < 14) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

// Emails the new account holder their sign-in email and password.
function buildCredentialsEmail({ email, name, role, password }) {
  const html = `<p>Hello ${escapeHtml(name || role)},</p>`
    + `<p>Your Tap &amp; Go ${escapeHtml(role)} account has been created by an administrator. Use these details to sign in:</p>`
    + `<p><strong>Email:</strong> ${escapeHtml(email)}<br><strong>Password:</strong> ${escapeHtml(password)}</p>`
    + `<p>Sign in to the Tap &amp; Go app with the email and password above. Please keep them private.</p>`
    + `<p>If you were not expecting this email, contact your administrator.</p>`;
  return { to: email, subject: `Your Tap & Go ${role} account login`, html };
}

// Sends the login email + password to the user. Resolves to an error message (or '') so callers can warn the admin without exposing the password.
async function sendStaffCredentials(details) {
  try {
    await Promise.race([
      sendEmail(buildCredentialsEmail(details)),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Email sending timed out.')), 12000))
    ]);
    return '';
  } catch (error) {
    console.error('Login email failed:', error.message); return `The account was created, but the login email could not be sent to ${details.email} (${error.message}). Use Reset password via email to try again.`; }
}

function ensureEmailConfigured() {
  if (!process.env.BREVO_API_KEY && (!process.env.EMAIL_USER || !process.env.EMAIL_PASS)) {
    throw Object.assign(
      new Error('Email is not configured. Set BREVO_API_KEY (or EMAIL_USER and EMAIL_PASS) on the backend so login details can be sent.'),
      { status: 503, expose: true }
    );
  }
}

module.exports = { generateTemporaryPassword, sendStaffCredentials, ensureEmailConfigured, createInvitationToken, ensureInvitationConfigured, sendStaffInvitation, sendStaffInvitationAsync, sendStaffPasswordReset, sendStaffPasswordResetAsync, sendEmail, sendEmailAsync };