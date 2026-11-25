import { useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { api, apiErrorMessage } from './api.js';

export default function AccountModal({ onClose, onAuthenticated, notify }) {
  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('CUSTOMER');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const registering = mode === 'register';
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post(registering ? '/auth/register' : '/auth/login', values);
      if (registering) {
        setEmail(String(values.email));
        setRole('CUSTOMER');
        setMode('login');
        notify(data.message);
        return;
      }
      onAuthenticated(data.user);
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return <div className="modal-backdrop" onClick={onClose}>
    <section className="account-modal" role="dialog" aria-modal="true" aria-labelledby="account-title" onClick={event => event.stopPropagation()}>
      <button className="modal-close" onClick={onClose} aria-label="Close account form"><X size={19} /></button>
      <div className="eyebrow">{mode === 'login' ? 'WELCOME HOME' : 'JOIN HOME CORE'}</div>
      <h2 id="account-title">{mode === 'login' ? <>Make yourself <em>at home.</em></> : <>Create your <em>account.</em></>}</h2>
      <p>{mode === 'login' ? 'Sign in to keep your favourite finds close.' : 'Create a customer or seller account to get started.'}</p>

      <form onSubmit={submit}>
        {mode === 'register' && <>
          <label>Account type<select name="role" value={role} onChange={event => setRole(event.target.value)}><option value="CUSTOMER">Customer</option><option value="SELLER">Seller</option></select></label>
          {role === 'SELLER' && <label>Business name<input name="businessName" minLength="2" maxLength="100" required /></label>}
          <label>Your name<input name="name" autoComplete="name" minLength="2" maxLength="80" required /></label>
        </>}
        <label>Email address<input name="email" type="email" autoComplete="email" maxLength="150" value={mode === 'login' ? email : undefined} onChange={mode === 'login' ? event => setEmail(event.target.value) : undefined} required placeholder="you@example.com" /></label>
        <label>Password<input name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength="8" maxLength="128" required placeholder={mode === 'login' ? 'At least 8 characters' : 'Choose a password'} /></label>
        <button className="button-primary" disabled={busy}>{busy ? (mode === 'login' ? 'Signing in…' : 'Creating account…') : (mode === 'login' ? 'Sign in' : 'Create account')} <ArrowRight size={16} /></button>
      </form>

      {error && <p className="account-form-error" role="alert">{error}</p>}
      <div className="signup-line">
        {mode === 'login' ? 'New to Home Core?' : 'Already have an account?'}
        <button type="button" onClick={() => { setError(''); setMode(mode === 'login' ? 'register' : 'login'); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button>
      </div>
    </section>
  </div>;
}
