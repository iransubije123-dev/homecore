import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Clock3, Mail, MapPin } from 'lucide-react';
import { api, apiErrorMessage } from './api.js';

export default function ContactPage() {
  const [searchParams] = useSearchParams();
  const topics = {
    shipping: 'Shipping & delivery',
    returns: 'Returns & exchanges',
    care: 'Product care',
    privacy: 'Privacy question',
    terms: 'Terms of service question',
  };
  const [subject, setSubject] = useState(() => topics[searchParams.get('topic')] || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const submit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const response = await api.post('/contact', Object.fromEntries(new FormData(form).entries()));
      setSuccess(response.data.message);
      form.reset();
      setSubject('');
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'Your message could not be sent. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return <>
    <header className="topbar contact-topbar">
      <Link to="/" className="brand" aria-label="Home Core storefront">
        <span className="brand-mark">h</span><span>HOME<span className="brand-light">CORE</span></span>
      </Link>
      <Link to="/" className="text-link"><ArrowLeft size={15} /> Back to the collection</Link>
    </header>
    <main className="contact-page">
      <div className="eyebrow">LOCAL SUPPORT · KIGALI, RWANDA</div>
      <h1>How can we <em>help?</em></h1>
      <p className="contact-intro">Questions about an order, a product, or making your home feel more like you? Send our team a note.</p>
      <div className="contact-layout">
        <section className="contact-details">
          <h2>Come say hello.</h2>
          <p>We’re a local team, here to help you find your way home.</p>
          <a href="mailto:info@homecare.rw"><Mail size={17} /> info@homecare.rw</a>
          <div><MapPin size={17} /><span>Kigali, Rwanda</span></div>
          <div><Clock3 size={17} /><span>Monday–Friday, 9am–5pm</span></div>
        </section>
        <form className="contact-form" onSubmit={submit}>
          <label>Your name<input name="name" autoComplete="name" minLength="2" maxLength="80" required /></label>
          <label>Email address<input name="email" type="email" autoComplete="email" maxLength="150" required /></label>
          <label>Phone number <span>(optional)</span><input name="phone" type="tel" autoComplete="tel" maxLength="30" /></label>
          <label>Subject<input name="subject" value={subject} onChange={event => setSubject(event.target.value)} minLength="3" maxLength="120" required /></label>
          <label>How can we help?<textarea name="message" rows="5" minLength="10" maxLength="3000" required /></label>
          {error && <p className="contact-feedback is-error" role="alert">{error}</p>}
          {success && <p className="contact-feedback is-success" role="status"><Check size={16} />{success}</p>}
          <button className="button-primary" disabled={busy}>{busy ? 'Sending…' : 'Send your message'} <ArrowRight size={16} /></button>
          <small>We’ll review your message and follow up using the email you provided.</small>
        </form>
      </div>
    </main>
  </>;
}
