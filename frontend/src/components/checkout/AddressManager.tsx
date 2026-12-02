import React, { useState } from 'react';
import { Address } from '@/types';
import { Plus, Check, Trash2, Loader2 } from 'lucide-react';
import type { AddressInput } from '@/api/shopApi';

interface AddressManagerProps {
  addresses: Address[];
  selectedAddressId: string | null;
  onSelectAddress: (addr: Address) => void;
  /** Persists via the API. Resolves to the updated list, or rejects with field errors. */
  onAddAddress: (input: AddressInput) => Promise<Address[]>;
  onDeleteAddress: (id: string) => Promise<unknown>;
  /** Wording differs between checkout ("deliver here") and the profile page ("default address"). */
  title?: string;
  submitLabel?: string;
}

const EMPTY_FORM: AddressInput = {
  name: '',
  mobile: '',
  pincode: '',
  address: '',
  locality: '',
  city: '',
  state: '',
  type: 'Home',
};

export const AddressManager: React.FC<AddressManagerProps> = ({
  addresses,
  selectedAddressId,
  onSelectAddress,
  onAddAddress,
  onDeleteAddress,
  title = 'Select Delivery Address',
  submitLabel = 'Save & Deliver Here',
}) => {
  const [showAddForm, setShowAddForm] = useState(addresses.length === 0);
  const [formData, setFormData] = useState<AddressInput>(EMPTY_FORM);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrors([]);
    try {
      const updated = await onAddAddress({ ...formData, isDefault: addresses.length === 0 });
      // The newly added address is the last one in the server response.
      const added = updated[updated.length - 1];
      if (added) onSelectAddress(added);
      setShowAddForm(false);
      setFormData(EMPTY_FORM);
    } catch (err) {
      setErrors(err instanceof Error ? [err.message] : (err as string[]));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    void onDeleteAddress(id);
  };

  const field = (
    key: keyof AddressInput,
    placeholder: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <input
      required
      aria-label={placeholder.replace(' *', '')}
      placeholder={placeholder}
      value={String(formData[key] ?? '')}
      onChange={e => setFormData({ ...formData, [key]: e.target.value })}
      className="bg-white border border-gray-200 p-2.5 rounded-lg focus:outline-none focus:border-rose-500 font-medium"
      {...props}
    />
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-900">{title}</h3>
        {!showAddForm && (
          <button
            onClick={() => setShowAddForm(true)}
            className="text-xs font-bold text-rose-700 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add New Address
          </button>
        )}
      </div>

      {/* Saved Addresses List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {addresses.map(addr => {
          const isSelected = selectedAddressId === addr.id;
          return (
            <div
              key={addr.id}
              onClick={() => onSelectAddress(addr)}
              className={`p-4 rounded-xl border-2 transition-all cursor-pointer relative ${
                isSelected
                  ? 'border-rose-600 bg-rose-50/40 shadow-sm'
                  : 'border-gray-200 bg-white hover:border-gray-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-xs text-gray-900">{addr.name}</span>
                  <span className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded text-[10px] font-bold uppercase">
                    {addr.type}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {isSelected && <Check className="w-4 h-4 text-rose-700 font-bold" />}
                  <button
                    onClick={e => handleDelete(addr.id, e)}
                    aria-label={`Delete address ${addr.name}`}
                    className="text-gray-300 hover:text-rose-700 p-1 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-gray-600 font-medium leading-relaxed">
                {addr.address}
                {addr.locality ? `, ${addr.locality}` : ''}
              </p>
              <p className="text-xs text-gray-600 font-medium">
                {addr.city}, {addr.state} - {addr.pincode}
              </p>
              <p className="text-xs font-bold text-gray-800 mt-2">Mobile: {addr.mobile}</p>
            </div>
          );
        })}
      </div>

      {/* Add New Address Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreate}
          className="bg-gray-50 border border-gray-200 p-4 rounded-xl space-y-3 animate-in fade-in"
        >
          <h4 className="text-xs font-extrabold text-gray-900 uppercase">Add New Address Details</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {field('name', 'Full Name *', { autoComplete: 'name' })}
            {field('mobile', '10-digit Mobile Number *', {
              type: 'tel',
              inputMode: 'numeric',
              maxLength: 10,
              autoComplete: 'tel-national',
            })}
            {field('pincode', 'PIN Code *', {
              inputMode: 'numeric',
              maxLength: 6,
              autoComplete: 'postal-code',
            })}
            {field('locality', 'Locality / Area', { required: false })}
            {field('city', 'City *', { autoComplete: 'address-level2' })}
            {field('state', 'State *', { autoComplete: 'address-level1' })}
          </div>
          <textarea
            required
            placeholder="Flat, House no., Building, Street Address *"
            value={formData.address}
            onChange={e => setFormData({ ...formData, address: e.target.value })}
            className="w-full bg-white border border-gray-200 p-2.5 rounded-lg text-xs font-medium focus:outline-none focus:border-rose-500"
            rows={2}
          />
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-gray-700">Type:</span>
            {(['Home', 'Office', 'Other'] as const).map(type => (
              <label key={type} className="flex items-center gap-1 text-xs font-medium cursor-pointer">
                <input
                  type="radio"
                  name="addrType"
                  checked={formData.type === type}
                  onChange={() => setFormData({ ...formData, type })}
                  className="text-rose-700 focus:ring-rose-500"
                />
                <span>{type}</span>
              </label>
            ))}
          </div>
          {errors.length > 0 && (
            <ul role="alert" className="text-[11px] font-bold text-rose-700 space-y-0.5">
              {errors.map(m => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
          <div className="flex gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-rose-600 text-white font-bold text-xs uppercase rounded-lg shadow hover:bg-rose-700 cursor-pointer disabled:opacity-60 flex items-center gap-1.5"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              {submitLabel}
            </button>
            {addresses.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 bg-gray-200 text-gray-700 font-bold text-xs uppercase rounded-lg hover:bg-gray-300 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
};
