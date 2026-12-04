import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Camera,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MapPin,
  ShieldAlert,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Avatar } from '@/components/ui/Avatar';
import { AddressManager } from '@/components/checkout/AddressManager';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { sessionEnded } from '@/store/slices/authSlice';
import {
  useChangePasswordMutation,
  useDeleteAccountMutation,
  useRemoveAvatarMutation,
  useUpdateProfileMutation,
  useUploadAvatarMutation,
} from '@/api/profileApi';
import {
  useAddAddressMutation,
  useDeleteAddressMutation,
  useGetAddressesQuery,
  useUpdateAddressMutation,
  type AddressInput,
} from '@/api/shopApi';
import { getApiError } from '@/api/baseApi';
import { resizeToSquareJpeg } from '@/utils/resizeImage';
import { formatDate } from '@/utils/format';
import type { Address, User } from '@/types';

type Tab = 'profile' | 'addresses' | 'security' | 'account';

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'profile', label: 'Profile', icon: <UserIcon className="w-4 h-4" aria-hidden="true" /> },
  { id: 'addresses', label: 'Addresses', icon: <MapPin className="w-4 h-4" aria-hidden="true" /> },
  { id: 'security', label: 'Password', icon: <KeyRound className="w-4 h-4" aria-hidden="true" /> },
  { id: 'account', label: 'Account', icon: <ShieldAlert className="w-4 h-4" aria-hidden="true" /> },
];

const inputClass =
  'w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-200 disabled:bg-gray-50 disabled:text-gray-600';
const labelClass = 'block text-xs font-bold text-gray-700 mb-1';
const primaryBtn =
  'px-5 py-2 bg-rose-600 text-white text-xs font-extrabold uppercase tracking-wider rounded-lg hover:bg-rose-700 disabled:opacity-50 cursor-pointer flex items-center gap-1.5';

/** Route component for /profile (inside <RequireAuth>). */
export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const user = useAppSelector(s => s.auth.user)!;
  const [tab, setTab] = useState<Tab>('profile');

  return (
    <Modal
      onClose={() => navigate('/')}
      title="My profile"
      maxWidth="max-w-4xl"
      className="max-h-[90vh] flex flex-col"
    >
      <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Avatar name={user.name} src={user.avatarUrl} size={44} />
          <div>
            <p className="text-base font-extrabold text-gray-900">{user.name}</p>
            <p className="text-xs text-gray-600">
              {user.email}
              {user.createdAt && ` · Member since ${formatDate(user.createdAt)}`}
            </p>
          </div>
        </div>
        <button
          onClick={() => navigate('/')}
          aria-label="Close profile"
          className="p-1 text-gray-500 hover:text-gray-800 rounded-lg cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex flex-col sm:flex-row flex-1 min-h-0">
        <nav
          aria-label="Profile sections"
          className="sm:w-48 shrink-0 border-b sm:border-b-0 sm:border-r border-gray-100 p-2 flex sm:flex-col gap-1 overflow-x-auto"
        >
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-bold whitespace-nowrap cursor-pointer ${
                tab === t.id ? 'bg-rose-50 text-rose-700' : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </nav>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {tab === 'profile' && <ProfileTab user={user} />}
          {tab === 'addresses' && <AddressesTab />}
          {tab === 'security' && <PasswordTab user={user} />}
          {tab === 'account' && <AccountTab user={user} />}
        </div>
      </div>
    </Modal>
  );
};

// ---------------------------------------------------------------------------------------------

const Feedback: React.FC<{ ok?: string | null; error?: string | null }> = ({ ok, error }) =>
  error ? (
    <p
      role="alert"
      className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"
    >
      {error}
    </p>
  ) : ok ? (
    <p
      role="status"
      className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2"
    >
      {ok}
    </p>
  ) : null;

const errorText = (err: unknown) => {
  const e = getApiError(err);
  return e.details?.map(d => d.message).join(' · ') || e.message;
};

const ProfileTab: React.FC<{ user: User }> = ({ user }) => {
  const [updateProfile, updateState] = useUpdateProfileMutation();
  const [uploadAvatar, uploadState] = useUploadAvatarMutation();
  const [removeAvatar, removeState] = useRemoveAvatarMutation();
  const [name, setName] = useState(user.name);
  const [mobile, setMobile] = useState(user.mobile ?? '');
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [photoMsg, setPhotoMsg] = useState<{ ok?: string; error?: string }>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const dirty = name.trim() !== user.name || mobile !== (user.mobile ?? '');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg({});
    try {
      await updateProfile({ name: name.trim(), mobile: mobile ? mobile : null }).unwrap();
      setMsg({ ok: 'Profile saved.' });
    } catch (err) {
      setMsg({ error: errorText(err) });
    }
  };

  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file
    if (!file) return;
    setPhotoMsg({});
    try {
      await uploadAvatar(await resizeToSquareJpeg(file)).unwrap();
      setPhotoMsg({ ok: 'Photo updated.' });
    } catch (err) {
      setPhotoMsg({
        error: err instanceof Error && !('status' in (err as object)) ? err.message : errorText(err),
      });
    }
  };

  return (
    <div className="space-y-8 max-w-lg">
      <section aria-labelledby="photo-heading" className="space-y-3">
        <h3 id="photo-heading" className="text-sm font-extrabold text-gray-900">
          Profile photo
        </h3>
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar name={user.name} src={user.avatarUrl} size={80} />
            {(uploadState.isLoading || removeState.isLoading) && (
              <span className="absolute inset-0 rounded-full bg-white/70 flex items-center justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-rose-600" aria-label="Uploading" />
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={onPhoto}
              className="sr-only"
              id="avatar-input"
            />
            <label
              htmlFor="avatar-input"
              className="px-4 py-2 border border-gray-300 rounded-lg text-xs font-bold text-gray-800 hover:border-gray-500 cursor-pointer flex items-center gap-1.5"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              {user.avatarUrl ? 'Change photo' : 'Upload photo'}
            </label>
            {user.avatarUrl && (
              <button
                onClick={async () => {
                  setPhotoMsg({});
                  try {
                    await removeAvatar().unwrap();
                    setPhotoMsg({ ok: 'Photo removed.' });
                  } catch (err) {
                    setPhotoMsg({ error: errorText(err) });
                  }
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                Remove
              </button>
            )}
          </div>
        </div>
        <p className="text-[11px] text-gray-600">
          JPEG, PNG or WebP up to 10 MB. It's cropped to a square and resized before upload.
        </p>
        <Feedback {...photoMsg} />
      </section>

      <form onSubmit={save} aria-labelledby="details-heading" className="space-y-4">
        <h3 id="details-heading" className="text-sm font-extrabold text-gray-900">
          Personal details
        </h3>
        <div>
          <label htmlFor="pf-name" className={labelClass}>
            Full name
          </label>
          <input
            id="pf-name"
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={e => setName(e.target.value)}
            autoComplete="name"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="pf-mobile" className={labelClass}>
            Mobile number
          </label>
          <div className="flex">
            <span className="px-3 py-2 border border-r-0 border-gray-300 rounded-l-lg bg-gray-50 text-sm text-gray-700">
              +91
            </span>
            <input
              id="pf-mobile"
              inputMode="numeric"
              pattern="[6-9][0-9]{9}"
              maxLength={10}
              placeholder="10-digit mobile number"
              value={mobile}
              onChange={e => setMobile(e.target.value.replace(/\D/g, ''))}
              autoComplete="tel-national"
              className={`${inputClass} rounded-l-none`}
            />
          </div>
        </div>
        <div>
          <label htmlFor="pf-email" className={labelClass}>
            Email
          </label>
          <input
            id="pf-email"
            value={user.email}
            disabled
            className={inputClass}
            aria-describedby="pf-email-hint"
          />
          <p id="pf-email-hint" className="text-[11px] text-gray-600 mt-1">
            Your login email can't be changed here.
          </p>
        </div>
        <Feedback {...msg} />
        <button type="submit" disabled={!dirty || updateState.isLoading} className={primaryBtn}>
          {updateState.isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
          Save changes
        </button>
      </form>
    </div>
  );
};

const AddressesTab: React.FC = () => {
  const { data: addresses = [], isLoading } = useGetAddressesQuery();
  const [addAddress] = useAddAddressMutation();
  const [updateAddress] = useUpdateAddressMutation();
  const [deleteAddress] = useDeleteAddressMutation();
  const defaultId = addresses.find(a => a.isDefault)?.id ?? null;

  const makeDefault = (a: Address) => {
    if (a.isDefault) return;
    const { id, isDefault: _d, ...rest } = a;
    void updateAddress({ id, ...rest, isDefault: true });
  };

  const add = async (input: AddressInput) => {
    try {
      return await addAddress(input).unwrap();
    } catch (err) {
      const e = getApiError(err);
      throw e.details?.map(d => d.message) ?? [e.message];
    }
  };

  if (isLoading)
    return <Loader2 className="w-5 h-5 animate-spin text-rose-600" aria-label="Loading addresses" />;
  return (
    <div className="space-y-2">
      <p className="text-xs text-gray-600">Tap an address to make it your default for checkout.</p>
      <AddressManager
        title="Saved addresses"
        submitLabel="Save address"
        addresses={addresses}
        selectedAddressId={defaultId}
        onSelectAddress={makeDefault}
        onAddAddress={add}
        onDeleteAddress={id => deleteAddress(id).unwrap()}
      />
    </div>
  );
};

const PasswordField: React.FC<{
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  minLength?: number;
}> = ({ id, label, value, onChange, autoComplete, minLength }) => {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          required
          minLength={minLength}
          value={value}
          onChange={e => onChange(e.target.value)}
          autoComplete={autoComplete}
          className={`${inputClass} pr-10`}
        />
        <button
          type="button"
          onClick={() => setShow(s => !s)}
          aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-600 hover:text-gray-900 cursor-pointer"
        >
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};

const PasswordTab: React.FC<{ user: User }> = ({ user }) => {
  const [changePassword, state] = useChangePasswordMutation();
  // Google-only accounts have no password yet: they SET one (nothing to confirm) instead of changing it.
  const hasPassword = user.hasPassword !== false;
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const mismatch = confirm.length > 0 && confirm !== next;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mismatch) return;
    setMsg({});
    try {
      await changePassword(
        hasPassword ? { currentPassword: current, newPassword: next } : { newPassword: next },
      ).unwrap();
      setCurrent('');
      setNext('');
      setConfirm('');
      setMsg({
        ok: hasPassword
          ? 'Password changed. You were signed out on your other devices.'
          : 'Password set. You can now log in with your email and password too.',
      });
    } catch (err) {
      setMsg({ error: errorText(err) });
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 max-w-sm" aria-labelledby="pw-heading">
      <h3 id="pw-heading" className="text-sm font-extrabold text-gray-900">
        {hasPassword ? 'Change password' : 'Set a password'}
      </h3>
      {!hasPassword && (
        <p className="text-xs text-gray-700">
          You sign in with Google. Add a password to also log in with <strong>{user.email}</strong> and a
          password.
        </p>
      )}
      {hasPassword && (
        <PasswordField
          id="pw-current"
          label="Current password"
          value={current}
          onChange={setCurrent}
          autoComplete="current-password"
        />
      )}
      <PasswordField
        id="pw-new"
        label="New password"
        value={next}
        onChange={setNext}
        autoComplete="new-password"
        minLength={8}
      />
      <p className="text-[11px] text-gray-600 -mt-2">At least 8 characters.</p>
      <PasswordField
        id="pw-confirm"
        label="Confirm new password"
        value={confirm}
        onChange={setConfirm}
        autoComplete="new-password"
        minLength={8}
      />
      {mismatch && (
        <p role="alert" className="text-xs font-bold text-rose-700">
          The passwords don't match.
        </p>
      )}
      <Feedback {...msg} />
      <button
        type="submit"
        disabled={state.isLoading || mismatch || (hasPassword && !current) || next.length < 8}
        className={primaryBtn}
      >
        {state.isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
        {hasPassword ? 'Update password' : 'Set password'}
      </button>
    </form>
  );
};

const AccountTab: React.FC<{ user: User }> = ({ user }) => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [deleteAccount, state] = useDeleteAccountMutation();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const hasPassword = user.hasPassword !== false;

  if (user.role === 'admin') {
    return <p className="text-sm text-gray-700">Admin accounts can't be deleted from the profile page.</p>;
  }

  const confirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await deleteAccount(hasPassword ? { password, confirm: 'DELETE' } : { confirm: 'DELETE' }).unwrap();
      // Navigate first, then end the session, so the route guard doesn't pop the login modal.
      navigate('/', { replace: true });
      dispatch(sessionEnded());
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <section
      aria-labelledby="danger-heading"
      className="max-w-lg border border-rose-200 rounded-xl p-5 space-y-3"
    >
      <h3 id="danger-heading" className="text-sm font-extrabold text-rose-800 flex items-center gap-2">
        <Trash2 className="w-4 h-4" aria-hidden="true" /> Delete account
      </h3>
      <ul className="text-xs text-gray-700 list-disc pl-5 space-y-1">
        <li>Your profile, saved addresses, bag, wishlist and chat history are permanently deleted.</li>
        <li>Orders that haven't shipped are cancelled. Paid ones are refunded.</li>
        <li>Past orders are kept for accounting, with your name and phone number removed.</li>
        {user.role === 'seller' && <li>All your products are removed from the store.</li>}
        <li>This can't be undone.</li>
      </ul>
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="px-4 py-2 border border-rose-300 text-rose-800 text-xs font-extrabold uppercase rounded-lg hover:bg-rose-50 cursor-pointer"
        >
          Delete my account
        </button>
      ) : (
        <form onSubmit={confirmDelete} className="space-y-3 pt-1">
          {hasPassword && (
            <PasswordField
              id="del-password"
              label="Your password"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
            />
          )}
          <div>
            <label htmlFor="del-confirm" className={labelClass}>
              Type <strong>DELETE</strong> to confirm
            </label>
            <input
              id="del-confirm"
              value={typed}
              onChange={e => setTyped(e.target.value)}
              autoComplete="off"
              className={inputClass}
            />
          </div>
          <Feedback error={error} />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={typed !== 'DELETE' || (hasPassword && !password) || state.isLoading}
              className="px-4 py-2 bg-rose-700 text-white text-xs font-extrabold uppercase rounded-lg hover:bg-rose-800 disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
            >
              {state.isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              Permanently delete
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
};
