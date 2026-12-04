import React, { useState } from 'react';
import { X, Lock, Mail, User as UserIcon } from 'lucide-react';
import { useAppDispatch } from '@/store/hooks';
import { sessionStarted, setIsAuthOpen } from '@/store/slices/authSlice';
import {
  useAuthConfigQuery,
  useGoogleLoginMutation,
  useLoginMutation,
  useRegisterMutation,
} from '@/api/authApi';
import { getApiError, type ApiErrorBody } from '@/api/baseApi';
import { Modal } from '@/components/ui/Modal';
import { GoogleSignInButton } from './GoogleSignInButton';

/** "or" between the Google button and the email form; hidden when Google sign-in is off. */
const GoogleDivider: React.FC = () => {
  const { data } = useAuthConfigQuery();
  if (!data?.googleClientId) return null;
  return (
    <div className="flex items-center gap-3 text-[11px] font-bold uppercase text-gray-500" aria-hidden="true">
      <span className="flex-1 h-px bg-gray-200" />
      or use email
      <span className="flex-1 h-px bg-gray-200" />
    </div>
  );
};

const inputClass =
  'w-full bg-gray-50 border border-gray-200 text-xs rounded-xl pl-9 pr-3 py-2.5 font-medium focus:outline-none focus:border-rose-500 focus:bg-white';

export const AuthModal: React.FC = () => {
  const dispatch = useAppDispatch();
  const [login, loginState] = useLoginMutation();
  const [register, registerState] = useRegisterMutation();
  const [googleLogin, googleState] = useGoogleLoginMutation();
  const loading = loginState.isLoading || registerState.isLoading || googleState.isLoading;
  const [apiError, setApiError] = useState<ApiErrorBody | null>(null);
  const [errorFromGoogle, setErrorFromGoogle] = useState(false);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [seller, setSeller] = useState(false);

  const close = () => dispatch(setIsAuthOpen(false));

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setApiError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);
    setErrorFromGoogle(false);
    try {
      const session =
        mode === 'login'
          ? await login({ email, password }).unwrap()
          : await register({ name, email, password, role: seller ? 'seller' : 'user' }).unwrap();
      dispatch(sessionStarted(session));
    } catch (err) {
      setApiError(getApiError(err));
    }
  };

  const handleGoogle = async (credential: string) => {
    setApiError(null);
    setErrorFromGoogle(true);
    try {
      dispatch(sessionStarted(await googleLogin({ credential }).unwrap()));
    } catch (err) {
      setApiError(getApiError(err));
    }
  };

  // Server-side validation messages (422) are shown as a list; other errors as a single message.
  // A Google 409 means "linked to another Google account" and keeps the server's own message.
  const errorText = apiError?.details?.length
    ? apiError.details.map(d => d.message).join(' · ')
    : apiError?.code === 'CONFLICT' && !errorFromGoogle
      ? 'An account with this email already exists. Try logging in.'
      : apiError?.code === 'RATE_LIMITED'
        ? 'Too many attempts. Please wait a few minutes and try again.'
        : apiError?.message;

  return (
    <Modal onClose={close} title={mode === 'login' ? 'Login' : 'Create account'} maxWidth="max-w-md">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500 p-6 text-white text-center relative">
        <button
          onClick={close}
          aria-label="Close"
          className="absolute top-4 right-4 text-white/80 hover:text-white p-1"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="w-12 h-12 bg-white text-rose-700 rounded-xl font-black text-2xl flex items-center justify-center mx-auto shadow-lg mb-2">
          M
        </div>
        <p className="text-lg font-black uppercase tracking-tight">Login or Signup</p>
        <p className="text-xs text-rose-100 font-medium">
          Get access to your Orders, Wishlist & Recommendations
        </p>
      </div>

      <div className="p-6 space-y-5">
        {/* Mode Switcher */}
        <div
          role="tablist"
          className="flex border-b border-gray-100 font-extrabold text-xs uppercase tracking-wider"
        >
          {(['login', 'register'] as const).map(m => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => switchMode(m)}
              className={`flex-1 py-2.5 text-center border-b-2 transition-colors ${
                mode === m ? 'border-rose-600 text-rose-700' : 'border-transparent text-gray-500'
              }`}
            >
              {m === 'login' ? 'Login' : 'Register'}
            </button>
          ))}
        </div>

        <GoogleSignInButton
          onCredential={handleGoogle}
          text={mode === 'login' ? 'continue_with' : 'signup_with'}
        />
        <GoogleDivider />

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div className="relative">
              <UserIcon className="w-4 h-4 text-gray-500 absolute left-3 top-3" aria-hidden="true" />
              <input
                type="text"
                required
                minLength={2}
                autoComplete="name"
                aria-label="Full name"
                placeholder="Full Name"
                value={name}
                onChange={e => setName(e.target.value)}
                className={inputClass}
              />
            </div>
          )}

          <div className="relative">
            <Mail className="w-4 h-4 text-gray-500 absolute left-3 top-3" aria-hidden="true" />
            <input
              type="email"
              required
              autoComplete="email"
              aria-label="Email address"
              placeholder="Email Address"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="relative">
            <Lock className="w-4 h-4 text-gray-500 absolute left-3 top-3" aria-hidden="true" />
            <input
              type="password"
              required
              minLength={mode === 'register' ? 8 : undefined}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              aria-label="Password"
              placeholder={mode === 'register' ? 'Password (min. 8 characters)' : 'Password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              className={inputClass}
            />
          </div>

          {mode === 'register' && (
            <label className="flex items-center gap-2 pt-1 text-xs font-bold text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={seller}
                onChange={e => setSeller(e.target.checked)}
                className="accent-rose-600"
              />
              Register as a seller
              <span className="text-[10px] font-bold text-gray-500">(lets you list products)</span>
            </label>
          )}

          {errorText && (
            <p
              role="alert"
              className="text-xs font-bold text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200"
            >
              {errorText}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-rose-600 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-lg hover:bg-rose-700 transition-all cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Please wait…' : mode === 'login' ? 'Continue' : 'Create Account'}
          </button>

          {mode === 'login' && (
            <p className="text-[11px] text-gray-500 text-center">
              Demo: <code>john@example.com</code> / <code>password123</code> · seller:{' '}
              <code>seller@example.com</code> / <code>seller1234</code>
            </p>
          )}
        </form>
      </div>
    </Modal>
  );
};
