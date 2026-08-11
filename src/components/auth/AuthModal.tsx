import React, { useState } from 'react';
import { User } from '../../types';
import mockUsers from '../../data/mockUsers';
import { X, Lock, Mail, User as UserIcon, ShieldCheck, Sparkles } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLogin?: (user: User) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onLogin }) => {
  if (!isOpen) return null;

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('john@example.com');
  const [password, setPassword] = useState('a');
  const [seller, setSeller] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    setTimeout(() => {
      setLoading(false);

      if (mode === 'login') {
        const user = mockUsers.find(u => u.email === email);

        if (user) {
          onLogin?.(user);
          onClose();
        } else {
          setErrorMsg('Invalid email or password. Please try again.');
        }
      }
    }, 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto font-sans">
      <div className="bg-white rounded-2xl max-w-md w-full my-8 overflow-hidden shadow-2xl border border-gray-100 relative text-gray-900">
        
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500 p-6 text-white text-center relative">
          <button onClick={onClose} className="absolute top-4 right-4 text-white/80 hover:text-white p-1">
            <X className="w-5 h-5" />
          </button>
          <div className="w-12 h-12 bg-white text-rose-600 rounded-xl font-black text-2xl flex items-center justify-center mx-auto shadow-lg mb-2">
            M
          </div>
          <h2 className="text-lg font-black uppercase tracking-tight">Login or Signup</h2>
          <p className="text-xs text-rose-100 font-medium">Get access to your Orders, Wishlist & Recommendations</p>
        </div>

        {/* Form Body */}
        <div className="p-6 space-y-5">

          {/* Mode Switcher */}
          <div className="flex border-b border-gray-100 font-extrabold text-xs uppercase tracking-wider">
            <button
              onClick={() => setMode('login')}
              className={`flex-1 py-2.5 text-center border-b-2 transition-colors ${
                mode === 'login' ? 'border-rose-600 text-rose-600' : 'border-transparent text-gray-400'
              }`}
            >
              Login
            </button>
            <button
              onClick={() => setMode('register')}
              className={`flex-1 py-2.5 text-center border-b-2 transition-colors ${
                mode === 'register' ? 'border-rose-600 text-rose-600' : 'border-transparent text-gray-400'
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div className="relative">
                <UserIcon className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  placeholder="Full Name"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 text-xs rounded-xl pl-9 pr-3 py-2.5 font-medium focus:outline-none focus:border-rose-500 focus:bg-white"
                />
              </div>
            )}

            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
              <input
                type="email"
                required
                placeholder="Email Address"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 text-xs rounded-xl pl-9 pr-3 py-2.5 font-medium focus:outline-none focus:border-rose-500 focus:bg-white"
              />
            </div>

            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
              <input
                type="password"
                required
                placeholder="Password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 text-xs rounded-xl pl-9 pr-3 py-2.5 font-medium focus:outline-none focus:border-rose-500 focus:bg-white"
              />
            </div>

            {mode === 'register' && (
              <div className="flex items-center gap-3 pt-1">
                <span className="text-xs font-bold text-gray-700">Be a seller:</span>
                <label className="flex items-center gap-1 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    name="seller"
                    checked={seller}
                    onChange={e => setSeller(e.target.checked)}
                    className="text-rose-600 focus:ring-rose-500"
                  />
                </label>
                <span className="text-[10px] font-bold text-gray-400">only click if you want to be Seller on Myntra!</span>
              </div>
            )}

            {errorMsg && (
              <p className="text-xs font-bold text-rose-600 bg-rose-50 p-2.5 rounded-lg border border-rose-200">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-rose-600 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-lg hover:bg-rose-700 transition-all cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Authenticating...' : mode === 'login' ? 'CONTINUE' : 'CREATE ACCOUNT'}
            </button>
          </form>

        </div>

      </div>
    </div>
  );
};
