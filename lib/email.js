import nodemailer from 'nodemailer';
import { HttpError } from './http.js';

let fake;

// Lets tests and the local dev server avoid sending real email. Takes { sendMail, verify, close }.
export function useMailer(mailer) { fake = mailer; }

// The Gmail account that sends everything, or '' when email is not set up.
export function senderAddress() {
  const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
  return GMAIL_USER && GMAIL_APP_PASSWORD ? GMAIL_USER.trim() : '';
}

function openMailer() {
  return fake || nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true, // Vercel blocks port 25 only
    auth: { user: senderAddress(), pass: process.env.GMAIL_APP_PASSWORD.replace(/\s/g, '') }, // Google shows it with spaces
    pool: true, maxConnections: 3,
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000,
  });
}

// Sends one separate email per address, so nobody sees anyone else's.
// Resolves to { sent, failed }, two lists of addresses.
export async function sendEach(addresses, { subject, text, html }) {
  const from = senderAddress();
  if (!from) throw new HttpError(503, 'Email is not set up yet. Add GMAIL_USER and GMAIL_APP_PASSWORD in Vercel, then redeploy.');
  const mailer = openMailer();
  try {
    try {
      await mailer.verify();
    } catch (err) {
      console.error('Gmail sign-in failed:', err.code, err.responseCode);
      throw new HttpError(502, err.code === 'EAUTH'
        ? 'Gmail did not accept the sign-in, so nothing was sent. Check GMAIL_USER and GMAIL_APP_PASSWORD in Vercel.'
        : 'Gmail could not be reached, so nothing was sent. Please try again.');
    }
    const outcomes = await Promise.allSettled(addresses.map(address => mailer.sendMail({
      from: { name: 'FriendlyBets', address: from },
      to: { name: '', address }, // an object, so an odd address is never read as a list
      subject: subject.replace(/[\r\n]+/g, ' '),
      text, html,
    })));
    const sent = [], failed = [];
    outcomes.forEach((outcome, i) => {
      (outcome.status === 'fulfilled' ? sent : failed).push(addresses[i]);
      if (outcome.status === 'rejected') console.error('An email failed:', outcome.reason?.code, outcome.reason?.responseCode);
    });
    return { sent, failed };
  } finally {
    mailer.close();
  }
}
