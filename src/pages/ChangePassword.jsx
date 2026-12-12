import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { C } from '../theme';
import logo from '../assets/brand/logo_full.png';

/**
 * Choose a new password (POST /api/auth/change-password/).
 *
 * forced: an admin made this account or set a temporary password for it, so the
 * server refuses everything else until the person picks their own. The page then
 * fills the window and the only other way out is logging out.
 * Otherwise it is the "Change password" page inside the website.
 */
export default function ChangePassword({ forced = false }) {
  const { passwordChanged, logout } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext]       = useState('');
  const [again, setAgain]     = useState('');
  const [showPw, setShowPw]   = useState(false);
  const [error, setError]     = useState('');
  const [done, setDone]       = useState(false);
  const [saving, setSaving]   = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setDone(false);
    if (next.length < 8)  return setError('Your new password needs at least 8 characters.');
    if (next !== again)   return setError('The new passwords do not match.');
    setSaving(true);
    try {
      const data = await api.changePassword(current, next, again);
      passwordChanged(data);
      if (!forced) {
        setCurrent(''); setNext(''); setAgain('');
        setDone(true);
      }
    } catch (err) {
      setError(err?.message || 'Could not change the password. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const label = { display: 'block', fontSize: 13, fontWeight: 700, color: C.text, marginBottom: 8 };
  const box = {
    display: 'flex', alignItems: 'center', gap: 10, height: 50, padding: '0 16px',
    borderRadius: 16, backgroundColor: C.background,
  };
  const input = {
    flex: 1, minWidth: 0, height: '100%', border: 'none', outline: 'none', background: 'transparent',
    fontSize: 15, fontWeight: 500, color: C.text, fontFamily: 'inherit',
  };
  const field = (id, text, value, onChange, Icon, placeholder, autoComplete) => (
    <div>
      <label style={label} htmlFor={id}>{text}</label>
      <div style={box}>
        <Icon size={18} color={C.textTertiary} />
        <input id={id} type={showPw ? 'text' : 'password'} value={value} required
          onChange={e => onChange(e.target.value)} placeholder={placeholder}
          autoComplete={autoComplete} style={input} />
      </div>
    </div>
  );

  const card = (
    <div style={{
      width: '100%', maxWidth: 440, background: '#fff', borderRadius: 28, padding: 32,
      boxShadow: '0 18px 50px rgba(17,24,39,0.10)',
    }}>
      {forced && <img src={logo} alt="RiceFlow" style={{ width: 120, height: 'auto', display: 'block', marginBottom: 22 }} />}
      <h1 style={{ fontSize: 26, lineHeight: '32px', fontWeight: 700, letterSpacing: '-0.6px', color: C.text }}>
        {forced ? 'Choose your own password' : 'Change password'}
      </h1>
      <p style={{ fontSize: 14, color: C.textSecondary, marginTop: 6, marginBottom: 22, lineHeight: '20px' }}>
        {forced
          ? 'The password in your email is only temporary. Choose your own password to open the admin website.'
          : 'You stay signed in here. Other devices signed in to this account will need to log in again.'}
      </p>

      {error && (
        <div role="alert" style={{
          marginBottom: 16, padding: '12px 14px', borderRadius: 14,
          backgroundColor: C.errorLight, fontSize: 13, fontWeight: 600, color: '#B91C1C',
        }}>
          {error}
        </div>
      )}
      {done && (
        <div role="status" style={{
          marginBottom: 16, padding: '12px 14px', borderRadius: 14,
          backgroundColor: C.successLight, fontSize: 13, fontWeight: 600, color: C.primaryDark,
        }}>
          Password changed. Use the new one the next time you sign in.
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {field('cp-current', forced ? 'Temporary password (from the email)' : 'Current password',
          current, setCurrent, KeyRound, forced ? 'For example: Kp7m-Qx3r-Tz9w' : 'Your current password', 'current-password')}
        {field('cp-new', 'New password', next, setNext, Lock, 'At least 8 characters', 'new-password')}
        {field('cp-again', 'Confirm new password', again, setAgain, Lock, 'Type it again', 'new-password')}

        <button type="button" onClick={() => setShowPw(v => !v)}
          style={{
            alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 6,
            background: 'none', border: 'none', padding: 0, cursor: 'pointer',
            fontSize: 13, fontWeight: 600, color: C.textSecondary, fontFamily: 'inherit',
          }}>
          {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
          {showPw ? 'Hide passwords' : 'Show passwords'}
        </button>

        <button type="submit" disabled={saving}
          style={{
            height: 52, borderRadius: 18, border: 'none', marginTop: 4,
            backgroundColor: C.ink, color: '#fff', opacity: saving ? 0.6 : 1,
            fontSize: 15, fontWeight: 700, fontFamily: 'inherit', cursor: saving ? 'default' : 'pointer',
          }}>
          {saving ? 'Saving…' : 'Save password'}
        </button>
      </form>

      {forced && (
        <button onClick={logout}
          style={{
            display: 'block', margin: '18px auto 0', background: 'none', border: 'none',
            fontSize: 13, fontWeight: 600, color: C.textSecondary, cursor: 'pointer', fontFamily: 'inherit',
          }}>
          Log out
        </button>
      )}
    </div>
  );

  if (forced) {
    return (
      <div style={{
        minHeight: '100vh', width: '100vw', backgroundColor: C.background,
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, boxSizing: 'border-box',
      }}>
        {card}
      </div>
    );
  }
  return (
    <div style={{ padding: '32px 40px', backgroundColor: C.background, minHeight: '100%' }}>
      {card}
    </div>
  );
}
