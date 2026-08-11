import React, { useState } from 'react';
import { Product, Order, Category } from '../../types';
import { ShieldCheck, Plus, Edit2, Trash2, Package, DollarSign, Users, X, Check } from 'lucide-react';

interface AdminDashboardProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  onAddProduct?: (p: Partial<Product>) => void;
  onUpdateProduct?: (p: Partial<Product>) => void;
  onDeleteProduct?: (id: string) => void;
}


export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  isOpen,
  onClose,
  products,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
}) => {
  if (!isOpen) return null;

  const [activeTab, setActiveTab] = useState<'overview' | 'products' | 'orders'>('overview');
  const [orders, setOrders] = useState<Order[]>([]);

  // Product CRUD Modal state
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [showProductModal, setShowProductModal] = useState(false);

  const handleUpdateOrderStatus = (orderId: string, status: string) => {
    setOrders(prev =>
      prev.map(o => (o.id === orderId ? { ...o, orderStatus: status as any } : o))
    );
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct?.title) return;

    if (editingProduct.id) {
      onUpdateProduct?.(editingProduct);
    } else {
      onAddProduct?.(editingProduct);
    }
    setShowProductModal(false);
    setEditingProduct(null);
  };

  const handleDeleteProduct = (prodId: string) => {
    if (!confirm('Are you sure you want to delete this product?')) return;
    onDeleteProduct?.(prodId);
  };

  const totalRevenue = orders.reduce((sum, o) => sum + o.totalAmount, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto font-sans">
      <div className="bg-white rounded-2xl max-w-5xl w-full my-8 overflow-hidden shadow-2xl border border-gray-100 relative text-gray-900 max-h-[90vh] flex flex-col">
        
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-amber-500 text-white sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6" />
            <div>
              <h2 className="text-base font-extrabold uppercase tracking-tight">Admin Management Dashboard</h2>
              <p className="text-[11px] font-semibold text-amber-100">Full control over Catalog, Inventory & Orders</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-white/80 hover:text-white rounded-lg">
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Admin Navigation Bar */}
        <div className="flex border-b border-gray-100 bg-gray-50 font-extrabold text-xs uppercase tracking-wider">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-6 py-3 border-b-2 transition-colors ${
              activeTab === 'overview' ? 'border-amber-600 text-amber-900 bg-white' : 'border-transparent text-gray-500'
            }`}
          >
            Overview Stats
          </button>
          <button
            onClick={() => setActiveTab('products')}
            className={`px-6 py-3 border-b-2 transition-colors ${
              activeTab === 'products' ? 'border-amber-600 text-amber-900 bg-white' : 'border-transparent text-gray-500'
            }`}
          >
            Products & Inventory ({products.length})
          </button>
          <button
            onClick={() => setActiveTab('orders')}
            className={`px-6 py-3 border-b-2 transition-colors ${
              activeTab === 'orders' ? 'border-amber-600 text-amber-900 bg-white' : 'border-transparent text-gray-500'
            }`}
          >
            Manage Orders ({orders.length})
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
          
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-rose-50 border border-rose-100 p-4 rounded-xl">
                  <span className="text-[10px] font-extrabold uppercase text-rose-500 block">Total Sales Revenue</span>
                  <p className="text-2xl font-black text-rose-700 mt-1">₹{totalRevenue}</p>
                </div>
                <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl">
                  <span className="text-[10px] font-extrabold uppercase text-blue-500 block">Total Orders</span>
                  <p className="text-2xl font-black text-blue-700 mt-1">{orders.length}</p>
                </div>
                <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-xl">
                  <span className="text-[10px] font-extrabold uppercase text-emerald-500 block">Active Products</span>
                  <p className="text-2xl font-black text-emerald-700 mt-1">{products.length}</p>
                </div>
                <div className="bg-amber-50 border border-amber-100 p-4 rounded-xl">
                  <span className="text-[10px] font-extrabold uppercase text-amber-500 block">Top Brands</span>
                  <p className="text-2xl font-black text-amber-700 mt-1">{new Set(products.map(p => p.brand)).size}</p>
                </div>
              </div>

              <div className="bg-gray-50 border border-gray-100 p-5 rounded-xl">
                <h3 className="text-xs font-extrabold uppercase text-gray-900 mb-2">Quick Admin Actions</h3>
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      setEditingProduct({
                        title: '',
                        brand: 'Roadster',
                        category: 'Men',
                        price: 999,
                        originalPrice: 1999,
                        sizes: ['S', 'M', 'L', 'XL'],
                        stock: 50,
                      });
                      setShowProductModal(true);
                    }}
                    className="px-4 py-2 bg-amber-600 text-white font-bold text-xs uppercase rounded-lg shadow hover:bg-amber-700 cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Add New Product
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PRODUCTS */}
          {activeTab === 'products' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-xs font-extrabold uppercase text-gray-900">Product Inventory List</h3>
                <button
                  onClick={() => {
                    setEditingProduct({
                      title: '',
                      brand: 'Roadster',
                      category: 'Men',
                      price: 999,
                      originalPrice: 1999,
                      sizes: ['S', 'M', 'L', 'XL'],
                      stock: 50,
                    });
                    setShowProductModal(true);
                  }}
                  className="px-4 py-2 bg-amber-600 text-white font-bold text-xs uppercase rounded-lg shadow hover:bg-amber-700 cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Add Product
                </button>
              </div>

              <div className="divide-y divide-gray-100 border border-gray-100 rounded-xl overflow-hidden bg-white">
                {products.map(prod => (
                  <div key={prod.id} className="p-3.5 flex items-center justify-between gap-4 text-xs hover:bg-gray-50">
                    <div className="flex items-center gap-3">
                      <img src={prod.images[0]} alt={prod.title} referrerPolicy="no-referrer" className="w-12 h-14 object-cover object-top rounded bg-gray-100" />
                      <div>
                        <span className="font-extrabold text-amber-700 uppercase text-[10px]">{prod.brand}</span>
                        <p className="font-bold text-gray-900">{prod.title}</p>
                        <p className="text-gray-500 font-medium">{prod.category} | Stock: {prod.stock}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="font-black text-gray-900">₹{prod.price}</span>
                      <button
                        onClick={() => {
                          setEditingProduct(prod);
                          setShowProductModal(true);
                        }}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteProduct(prod.id)}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: ORDERS */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <h3 className="text-xs font-extrabold uppercase text-gray-900">Order Management & Status Pushing</h3>
              <div className="space-y-4">
                {orders.map(ord => (
                  <div key={ord.id} className="bg-white border border-gray-200 p-4 rounded-xl shadow-sm space-y-3 text-xs">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b pb-2">
                      <div>
                        <span className="font-black text-gray-900">{ord.id}</span>
                        <span className="ml-2 font-bold text-gray-500">by User ({ord.userId})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-rose-600">Total: ₹{ord.totalAmount}</span>
                        <select
                          value={ord.orderStatus}
                          onChange={e => handleUpdateOrderStatus(ord.id, e.target.value)}
                          className="bg-amber-100 text-amber-900 font-extrabold px-3 py-1 rounded text-xs border border-amber-300 cursor-pointer"
                        >
                          <option value="Placed">Placed</option>
                          <option value="Processing">Processing</option>
                          <option value="Shipped">Shipped</option>
                          <option value="Out for Delivery">Out for Delivery</option>
                          <option value="Delivered">Delivered</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex gap-2 text-gray-600 font-medium">
                      <span>Address: {ord.shippingAddress.name}, {ord.shippingAddress.city} - {ord.shippingAddress.pincode}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

      </div>

      {/* Product Edit/Add Modal */}
      {showProductModal && editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <form onSubmit={handleSaveProduct} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl font-sans text-xs">
            <h3 className="text-sm font-extrabold uppercase text-gray-900">
              {editingProduct.id ? 'Edit Product' : 'Add New Product'}
            </h3>

            <input
              type="text"
              required
              placeholder="Title *"
              value={editingProduct.title || ''}
              onChange={e => setEditingProduct({ ...editingProduct, title: e.target.value })}
              className="w-full bg-gray-50 border border-gray-200 p-2.5 rounded-lg font-medium"
            />

            <input
              type="text"
              required
              placeholder="Brand *"
              value={editingProduct.brand || ''}
              onChange={e => setEditingProduct({ ...editingProduct, brand: e.target.value })}
              className="w-full bg-gray-50 border border-gray-200 p-2.5 rounded-lg font-medium"
            />

            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                required
                placeholder="Current Price (₹) *"
                value={editingProduct.price || ''}
                onChange={e => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                className="bg-gray-50 border border-gray-200 p-2.5 rounded-lg font-medium"
              />
              <input
                type="number"
                placeholder="Original Price (₹)"
                value={editingProduct.originalPrice || ''}
                onChange={e => setEditingProduct({ ...editingProduct, originalPrice: Number(e.target.value) })}
                className="bg-gray-50 border border-gray-200 p-2.5 rounded-lg font-medium"
              />
            </div>

            <select
              value={editingProduct.category || 'Men'}
              onChange={e => setEditingProduct({ ...editingProduct, category: e.target.value as Category })}
              className="w-full bg-gray-50 border border-gray-200 p-2.5 rounded-lg font-bold cursor-pointer"
            >
              {['Men', 'Women', 'Kids', 'Home & Living', 'Beauty', 'Footwear'].map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <textarea
              placeholder="Product Description"
              value={editingProduct.description || ''}
              onChange={e => setEditingProduct({ ...editingProduct, description: e.target.value })}
              className="w-full bg-gray-50 border border-gray-200 p-2.5 rounded-lg font-medium"
              rows={2}
            />

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 py-2.5 bg-amber-600 text-white font-extrabold uppercase rounded-lg shadow hover:bg-amber-700 cursor-pointer"
              >
                Save Product
              </button>
              <button
                type="button"
                onClick={() => setShowProductModal(false)}
                className="px-4 py-2.5 bg-gray-200 text-gray-700 font-bold uppercase rounded-lg hover:bg-gray-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
};
