import React, { useState } from 'react';
import { useRecaptcha } from '../recaptcha';
import CaptchaUnavailable from 'components/CaptchaUnavailable';

// Must match functions/src/contactValidation.ts (the server re-checks everything).
const LIMITS = { name: 100, email: 254, messageMin: 10, messageMax: 5000 };

type Status =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'sent' }
  | { kind: 'error'; text: string };

const ERRORS: Record<string, string> = {
  'name-required': 'Please enter your name.',
  'name-too-long': `Please keep your name under ${LIMITS.name} characters.`,
  'email-invalid': 'Please enter a valid email address so I can reply.',
  'message-too-short': `Your message needs at least ${LIMITS.messageMin} characters.`,
  'message-too-long': `Please keep your message under ${LIMITS.messageMax} characters.`,
  'captcha-failed': 'The captcha check failed. Please tick the box again.',
  'rate-limited': "You've sent a few messages already. Please try again a bit later.",
};
const GENERIC_ERROR = "Something went wrong and your message wasn't sent. Please try again in a moment.";

const ContactForm: React.FC = () => {
  const { containerRef, getToken, reset, status: captchaStatus } = useRecaptcha();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // honeypot, see below
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < LIMITS.messageMin) {
      setStatus({ kind: 'error', text: ERRORS['message-too-short'] });
      return;
    }
    const token = getToken();
    if (!token) {
      setStatus({ kind: 'error', text: 'Please tick the "I\'m not a robot" box first.' });
      return;
    }

    setStatus({ kind: 'sending' });
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, message, website, token }),
      });
      if (res.ok) {
        setStatus({ kind: 'sent' });
        setName('');
        setEmail('');
        setMessage('');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setStatus({ kind: 'error', text: ERRORS[data.error ?? ''] ?? GENERIC_ERROR });
    } catch {
      setStatus({ kind: 'error', text: GENERIC_ERROR });
    } finally {
      reset(); // tokens are single-use
    }
  };

  if (status.kind === 'sent') {
    return (
      <section className="card contact-form-card">
        <h2>Message sent</h2>
        <p role="status">Thanks for getting in touch! I'll reply to the email address you gave as soon as I can.</p>
        <button type="button" className="primary-button" onClick={() => setStatus({ kind: 'idle' })}>
          Send another message
        </button>
      </section>
    );
  }

  const sending = status.kind === 'sending';

  return (
    <section className="card contact-form-card" aria-labelledby="contact-form-title">
      <h2 id="contact-form-title">Send me a message</h2>
      <form className="contact-form" onSubmit={handleSubmit} noValidate={false}>
        <div className="form-row">
          <div className="form-field">
            <label htmlFor="cf-name">Name</label>
            <input id="cf-name" name="name" type="text" autoComplete="name" required
              maxLength={LIMITS.name} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="form-field">
            <label htmlFor="cf-email">Email</label>
            <input id="cf-email" name="email" type="email" autoComplete="email" required
              maxLength={LIMITS.email} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="cf-message">Message</label>
          <textarea id="cf-message" name="message" rows={6} required
            minLength={LIMITS.messageMin} maxLength={LIMITS.messageMax}
            aria-describedby="cf-message-count"
            value={message} onChange={(e) => setMessage(e.target.value)} />
          <span id="cf-message-count" className="form-hint">{message.length} / {LIMITS.messageMax}</span>
        </div>

        {/* Honeypot: hidden from people and screen readers. Bots that fill in
            every field give themselves away, and the server silently drops them. */}
        <div className="form-extra" aria-hidden="true">
          <label htmlFor="cf-website">Website</label>
          <input id="cf-website" name="website" type="text" tabIndex={-1} autoComplete="off"
            value={website} onChange={(e) => setWebsite(e.target.value)} />
        </div>

        <div className={`recaptcha-container${captchaStatus === 'failed' ? '' : ' is-reserved'}`} ref={containerRef}></div>
        {captchaStatus === 'failed' && (
          <CaptchaUnavailable alternative="You can email or call me with the links below this form instead." />
        )}

        {status.kind === 'error' && <p className="form-error" role="alert">{status.text}</p>}

        <button type="submit" className="primary-button" disabled={sending || captchaStatus === 'failed'}>
          {sending ? 'Sending…' : 'Send message'}
        </button>
      </form>
    </section>
  );
};

export default ContactForm;
