import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { ShieldCheck, Plus, Edit2, Trash2, X, Loader2 } from 'lucide-react';
import { Category, OrderStatus, Product, ProductInput } from '@/types';
import { CATEGORIES } from '@/constants/catalog';
import { Modal } from '@/components/ui/Modal';
import { useAppSelector } from '@/store/hooks';
import { useGetAdminOrdersQuery, useUpdateOrderStatusMutation } from '@/api/shopApi';
import { NEXT_STATUSES, ORDER_STATUS_LABEL } from '@/constants/orders';
import {
  useCreateProductMutation,
  useDeleteProductMutation,
  useGetMyProductsQuery,
  useUpdateProductMutation,
} from '@/api/productsApi';
import { getApiError } from '@/api/baseApi';
import { formatPrice } from '@/utils/format';
import { AnalyticsDashboard } from './AnalyticsDashboard';

type EditableProduct = Partial<Product> & { imageUrl?: string };

const NEW_PRODUCT_TEMPLATE: EditableProduct = {
  title: '',
  brand: '',
  category: 'Men',
  price: 999,
  originalPrice: 1999,
  sizes: ['S', 'M', 'L', 'XL'],
  stock: 50,
  imageUrl: '',
};

/**
 * Seller/admin dashboard (route: /admin, guarded by <RequireAuth sellerOnly>).
 * Products: real API (sellers see their own, admins see all; ownership is enforced server-side).
 * Orders: admin-only API, status changes validated by the server's state machine.
 * Overview: server-side aggregation analytics (store scope for admins, seller scope for sellers).
 */
export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { data, isLoading: productsLoading } = useGetMyProductsQuery();
  const products = data?.items ?? [];
  const totalProducts = data?.meta.total ?? 0;
  const isAdmin = useAppSelector(state => state.auth.user?.role === 'admin');
  const { data: ordersData } = useGetAdminOrdersQuery(undefined, { skip: !isAdmin });
  const orders = ordersData?.items ?? [];
  const totalOrders = ordersData?.meta.total ?? 0;
  const [updateOrderStatus] = useUpdateOrderStatusMutation();
  const [orderError, setOrderError] = useState<string | null>(null);

  const changeStatus = async (orderId: string, status: OrderStatus) => {
    setOrderError(null);
    try {
      await updateOrderStatus({ orderId, status, note: 'Updated by admin' }).unwrap();
    } catch (err) {
      setOrderError(getApiError(err).message);
    }
  };

  const [createProduct, createState] = useCreateProductMutation();
  const [updateProduct, updateState] = useUpdateProductMutation();
  const [deleteProduct] = useDeleteProductMutation();
  const saving = createState.isLoading || updateState.isLoading;

  const [activeTab, setActiveTab] = useState<'overview' | 'products' | 'orders'>('overview');
  const [editingProduct, setEditingProduct] = useState<EditableProduct | null>(null);
  const [formError, setFormError] = useState('');

  const onClose = () => navigate('/');
  const openNewProduct = () => {
    setFormError('');
    setEditingProduct(NEW_PRODUCT_TEMPLATE);
  };
  const closeProductForm = () => setEditingProduct(null);

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    const { title, brand, price = 0 } = editingProduct;
    const originalPrice = editingProduct.originalPrice || price;
    // Quick client-side checks for instant feedback. The API re-validates everything.
    if (!title?.trim() || !brand?.trim()) return setFormError('Title and brand are required.');
    if (originalPrice < price)
      return setFormError('Original price (MRP) cannot be lower than the selling price.');

    const images = editingProduct.imageUrl?.trim()
      ? [editingProduct.imageUrl.trim(), ...(editingProduct.images ?? []).slice(1)]
      : (editingProduct.images ?? []);

    const body: ProductInput = {
      title: title.trim(),
      brand: brand.trim(),
      category: editingProduct.category ?? 'Men',
      images,
      price,
      originalPrice,
      description: editingProduct.description ?? '',
      sizes: editingProduct.sizes,
      stock: editingProduct.stock,
    };

    try {
      if (editingProduct.id) await updateProduct({ id: editingProduct.id, ...body }).unwrap();
      else await createProduct(body).unwrap();
      closeProductForm();
    } catch (err) {
      const apiError = getApiError(err);
      setFormError(
        apiError.details?.map(d => `${d.path.replace(/^body./, '')}: ${d.message}`).join(' · ') ||
          apiError.message,
      );
    }
  };

  const handleDeleteProduct = async (prodId: string) => {
    if (!confirm('Are you sure you want to delete this product?')) return;
    try {
      await deleteProduct(prodId).unwrap();
    } catch (err) {
      alert(getApiError(err).message);
    }
  };

  return (
    <Modal
      onClose={onClose}
      title="Admin dashboard"
      maxWidth="max-w-5xl"
      className="max-h-[90vh] flex flex-col"
    >
      {/* Header */}
      <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-amber-500 text-white">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          <div>
            <p className="text-base font-extrabold uppercase tracking-tight">Admin Management Dashboard</p>
            <p className="text-[11px] font-semibold text-amber-100">Catalog, Inventory & Orders</p>
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="Close dashboard"
          className="p-1 text-white/80 hover:text-white rounded-lg"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      {/* Admin Navigation Bar */}
      <div className="flex border-b border-gray-100 bg-gray-50 font-extrabold text-xs uppercase tracking-wider">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-6 py-3 border-b-2 transition-colors ${
            activeTab === 'overview'
              ? 'border-amber-600 text-amber-900 bg-white'
              : 'border-transparent text-gray-500'
          }`}
        >
          Overview
        </button>
        <button
          onClick={() => setActiveTab('products')}
          className={`px-6 py-3 border-b-2 transition-colors ${
            activeTab === 'products'
              ? 'border-amber-600 text-amber-900 bg-white'
              : 'border-transparent text-gray-500'
          }`}
        >
          Products & Inventory ({totalProducts})
        </button>
        <button
          onClick={() => setActiveTab('orders')}
          className={`px-6 py-3 border-b-2 transition-colors ${
            activeTab === 'orders'
              ? 'border-amber-600 text-amber-900 bg-white'
              : 'border-transparent text-gray-500'
          }`}
        >
          Manage Orders {isAdmin ? `(${totalOrders})` : ''}
        </button>
      </div>

      {/* Content Body */}
      <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Store-wide numbers for admins, own-product numbers for sellers (server-side aggregations). */}
            <AnalyticsDashboard scope={isAdmin ? 'store' : 'seller'} />

            <div className="bg-gray-50 border border-gray-100 p-5 rounded-xl">
              <h3 className="text-xs font-extrabold uppercase text-gray-900 mb-2">Quick actions</h3>
              <div className="flex gap-3">
                <button
                  onClick={openNewProduct}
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
                onClick={openNewProduct}
                className="px-4 py-2 bg-amber-600 text-white font-bold text-xs uppercase rounded-lg shadow hover:bg-amber-700 cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Add Product
              </button>
            </div>

            <div className="divide-y divide-gray-100 border border-gray-100 rounded-xl overflow-hidden bg-white">
              {productsLoading && (
                <p className="p-4 text-gray-500 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading products…
                </p>
              )}
              {!productsLoading && products.length === 0 && (
                <p className="p-4 text-gray-500">No products yet.</p>
              )}
              {products.map(prod => (
                <div
                  key={prod.id}
                  className="p-3.5 flex items-center justify-between gap-4 text-xs hover:bg-gray-50"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={prod.images[0]}
                      alt={prod.title}
                      referrerPolicy="no-referrer"
                      className="w-12 h-14 object-cover object-top rounded bg-gray-100"
                    />
                    <div>
                      <span className="font-extrabold text-amber-700 uppercase text-[10px]">
                        {prod.brand}
                      </span>
                      <p className="font-bold text-gray-900">{prod.title}</p>
                      <p className="text-gray-500 font-medium">
                        {prod.category} | Stock: {prod.stock}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-black text-gray-900">{formatPrice(prod.price)}</span>
                    <button
                      onClick={() => {
                        setFormError('');
                        setEditingProduct({ ...prod, imageUrl: prod.images[0] });
                      }}
                      aria-label={`Edit ${prod.title}`}
                      className="p-1.5 text-blue-600 hover:bg-blue-50 rounded"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteProduct(prod.id)}
                      aria-label={`Delete ${prod.title}`}
                      className="p-1.5 text-rose-700 hover:bg-rose-50 rounded"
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
            <h3 className="text-xs font-extrabold uppercase text-gray-900">
              Order Management & Status Pushing
            </h3>
            <div className="space-y-4">
              {!isAdmin && <p className="text-gray-500">Order management is available to admins.</p>}
              {orderError && (
                <p
                  role="alert"
                  className="font-bold text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200 text-xs"
                >
                  {orderError}
                </p>
              )}
              {isAdmin && orders.length === 0 && <p className="text-gray-500">No orders yet.</p>}
              {orders.map(ord => (
                <div
                  key={ord.id}
                  className="bg-white border border-gray-200 p-4 rounded-xl shadow-sm space-y-3 text-xs"
                >
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b pb-2">
                    <div>
                      <span className="font-black text-gray-900">{ord.orderNumber}</span>
                      <span className="ml-2 font-bold text-gray-500">
                        {ord.payment.method} · {ord.payment.status} ·{' '}
                        {new Date(ord.createdAt).toLocaleString('en-IN', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-rose-700">
                        Total: {formatPrice(ord.pricing.totalAmount)}
                      </span>
                      <select
                        value={ord.status}
                        aria-label={`Status for order ${ord.orderNumber}`}
                        disabled={NEXT_STATUSES[ord.status].length === 0}
                        onChange={e => changeStatus(ord.id, e.target.value as OrderStatus)}
                        className="bg-amber-100 text-amber-900 font-extrabold px-3 py-1 rounded text-xs border border-amber-300 cursor-pointer"
                      >
                        {/* Only the current status and the transitions the state machine allows. */}
                        {[ord.status, ...NEXT_STATUSES[ord.status]].map(st => (
                          <option key={st} value={st}>
                            {ORDER_STATUS_LABEL[st]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex gap-2 text-gray-600 font-medium">
                    <span>
                      Address: {ord.shippingAddress.name}, {ord.shippingAddress.city} -{' '}
                      {ord.shippingAddress.pincode}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Product Edit/Add Modal */}
      {editingProduct && (
        <Modal
          onClose={closeProductForm}
          title={editingProduct.id ? 'Edit product' : 'Add product'}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleSaveProduct} className="p-6 space-y-4 font-sans text-xs">
            <h3 className="text-sm font-extrabold uppercase text-gray-900">
              {editingProduct.id ? 'Edit Product' : 'Add New Product'}
            </h3>

            <input
              type="text"
              required
              placeholder="Title *"
              aria-label="Title"
              value={editingProduct.title || ''}
              onChange={e => setEditingProduct({ ...editingProduct, title: e.target.value })}
              className="w-full bg-gray-50 border border-gray-200 p-2.5 rounded-lg font-medium"
            />

            <input
              type="text"
              required
              placeholder="Brand *"
              aria-label="Brand"
              value={editingProduct.brand || ''}
              onChange={e => setEditingProduct({ ...editingProduct, brand: e.target.value })}
              className="w-full bg-gray-50 border border-gray-200 p-2.5 rounded-lg font-medium"
            />

            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                required
                placeholder="Current Price (₹) *"
                aria-label="Selling price"
                value={editingProduct.price || ''}
                onChange={e => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                className="bg-gray-50 border border-gray-200 p-2.5 rounded-lg font-medium"
              />
              <input
                type="number"
                placeholder="Original Price (₹)"
                aria-label="Original price (MRP)"
                value={editingProduct.originalPrice || ''}
                onChange={e =>
                  setEditingProduct({ ...editingProduct, originalPrice: Number(e.target.value) })
                }
                className="bg-gray-50 border border-gray-200 p-2.5 rounded-lg font-medium"
              />
            </div>

            <select
              aria-label="Category"
              value={editingProduct.category || 'Men'}
              onChange={e => setEditingProduct({ ...editingProduct, category: e.target.value as Category })}
              className="w-full bg-gray-50 border border-gray-200 p-2.5 rounded-lg font-bold cursor-pointer"
            >
              {CATEGORIES.map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <input
              type="url"
              required
              placeholder="Image URL (https://…) *"
              aria-label="Image URL"
              value={editingProduct.imageUrl || ''}
              onChange={e => setEditingProduct({ ...editingProduct, imageUrl: e.target.value })}
              className="w-full bg-gray-50 border border-gray-200 p-2.5 rounded-lg font-medium"
            />

            <textarea
              placeholder="Product Description"
              aria-label="Description"
              value={editingProduct.description || ''}
              onChange={e => setEditingProduct({ ...editingProduct, description: e.target.value })}
              className="w-full bg-gray-50 border border-gray-200 p-2.5 rounded-lg font-medium"
              rows={2}
            />

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 py-2.5 bg-amber-600 text-white font-extrabold uppercase rounded-lg shadow hover:bg-amber-700 cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                Save Product
              </button>
              <button
                type="button"
                onClick={closeProductForm}
                className="px-4 py-2.5 bg-gray-200 text-gray-700 font-bold uppercase rounded-lg hover:bg-gray-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            {formError && (
              <p
                role="alert"
                className="font-bold text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200"
              >
                {formError}
              </p>
            )}
          </form>
        </Modal>
      )}
    </Modal>
  );
};
