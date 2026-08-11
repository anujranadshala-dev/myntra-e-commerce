import React, { useState } from 'react';
import { Address } from '../../types';
import { Plus, Check, MapPin, Building, Home, Trash2 } from 'lucide-react';

interface AddressManagerProps {
  addresses: Address[];
  selectedAddressId: string | null;
  onSelectAddress: (addr: Address) => void;
  onSaveAddresses: (addresses: Address[]) => void;
}

export const AddressManager: React.FC<AddressManagerProps> = ({
  addresses,
  selectedAddressId,
  onSelectAddress,
  onSaveAddresses,
}) => {
  const [showAddForm, setShowAddForm] = useState(addresses.length === 0);
  const [formData, setFormData] = useState<Partial<Address>>({
    name: '',
    mobile: '',
    pincode: '560001',
    address: '',
    locality: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    type: 'Home',
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.mobile || !formData.address) return;

    const newAddr: Address = {
      id: `addr-${Date.now()}`,
      name: formData.name!,
      mobile: formData.mobile!,
      pincode: formData.pincode || '560001',
      address: formData.address!,
      locality: formData.locality || '',
      city: formData.city || 'Bengaluru',
      state: formData.state || 'Karnataka',
      type: formData.type as any || 'Home',
      isDefault: addresses.length === 0,
    };

    const updated = [...addresses, newAddr];
    onSaveAddresses(updated);
    onSelectAddress(newAddr);
    setShowAddForm(false);
    setFormData({ name: '', mobile: '', pincode: '560001', address: '', locality: '', city: 'Bengaluru', state: 'Karnataka', type: 'Home' });
  };

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = addresses.filter(a => a.id !== id);
    onSaveAddresses(updated);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-900">Select Delivery Address</h3>
        {!showAddForm && (
          <button
            onClick={() => setShowAddForm(true)}
            className="text-xs font-bold text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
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
                isSelected ? 'border-rose-600 bg-rose-50/40 shadow-sm' : 'border-gray-200 bg-white hover:border-gray-300'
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
                  {isSelected && <Check className="w-4 h-4 text-rose-600 font-bold" />}
                  <button
                    onClick={(e) => handleDelete(addr.id, e)}
                    className="text-gray-300 hover:text-rose-600 p-1 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-gray-600 font-medium leading-relaxed">{addr.address}, {addr.locality}</p>
              <p className="text-xs text-gray-600 font-medium">{addr.city}, {addr.state} - {addr.pincode}</p>
              <p className="text-xs font-bold text-gray-800 mt-2">Mobile: {addr.mobile}</p>
            </div>
          );
        })}
      </div>

      {/* Add New Address Form */}
      {showAddForm && (
        <form onSubmit={handleCreate} className="bg-gray-50 border border-gray-200 p-4 rounded-xl space-y-3 animate-in fade-in">
          <h4 className="text-xs font-extrabold text-gray-900 uppercase">Add New Address Details</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <input
              type="text"
              required
              placeholder="Full Name *"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              className="bg-white border border-gray-200 p-2.5 rounded-lg focus:outline-none focus:border-rose-500 font-medium"
            />
            <input
              type="tel"
              required
              placeholder="10-digit Mobile Number *"
              value={formData.mobile}
              onChange={e => setFormData({ ...formData, mobile: e.target.value })}
              className="bg-white border border-gray-200 p-2.5 rounded-lg focus:outline-none focus:border-rose-500 font-medium"
            />
            <input
              type="text"
              required
              placeholder="PIN Code (e.g. 560001) *"
              value={formData.pincode}
              onChange={e => setFormData({ ...formData, pincode: e.target.value })}
              className="bg-white border border-gray-200 p-2.5 rounded-lg focus:outline-none focus:border-rose-500 font-medium"
            />
            <input
              type="text"
              required
              placeholder="Locality / Area *"
              value={formData.locality}
              onChange={e => setFormData({ ...formData, locality: e.target.value })}
              className="bg-white border border-gray-200 p-2.5 rounded-lg focus:outline-none focus:border-rose-500 font-medium"
            />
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
            {['Home', 'Office', 'Other'].map(type => (
              <label key={type} className="flex items-center gap-1 text-xs font-medium cursor-pointer">
                <input
                  type="radio"
                  name="addrType"
                  checked={formData.type === type}
                  onChange={() => setFormData({ ...formData, type: type as any })}
                  className="text-rose-600 focus:ring-rose-500"
                />
                <span>{type}</span>
              </label>
            ))}
          </div>
          <div className="flex gap-2 pt-2">
            <button
              type="submit"
              className="px-5 py-2 bg-rose-600 text-white font-bold text-xs uppercase rounded-lg shadow hover:bg-rose-700 cursor-pointer"
            >
              Save & Deliver Here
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
