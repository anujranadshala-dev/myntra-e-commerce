import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Edit2, Loader2, Package, Plus, Search, Trash2 } from 'lucide-react';
import type { Category, Product, ProductInput } from '@/types';
import { CATEGORIES } from '@/constants/catalog';
import { Modal } from '@/components/ui/Modal';
import {
  useCreateProductMutation,
  useDeleteProductMutation,
  useGetMyProductsQuery,
  useUpdateProductMutation,
} from '@/api/productsApi';
import { getApiError } from '@/api/baseApi';
import { formatPrice } from '@/utils/format';
import {
  EmptyState,
  Pager,
  SectionHeader,
  Segmented,
  StockBadge,
  cardClass,
  inputClass,
  labelClass,
  primaryBtn,
  secondaryBtn,
} from './dashboardUi';

interface ProductsTabProps {
  isAdmin: boolean;
  userId: string;
  /** Pre-filled search, e.g. when "Restock" is clicked on the overview. */
  initialQuery?: string;
  /** Open the "Add product" form straight away (overview quick action). */
  startWithNew?: boolean;
}

/**
 * Products & inventory. A seller only ever sees (and can only change) their own products; the server
 * enforces that. An admin sees the whole catalogue and can narrow it to their own.
 */
export const ProductsTab: React.FC<ProductsTabProps> = ({
  isAdmin,
  userId,
  initialQuery = '',
  startWithNew,
}) => {
  const [scope, setScope] = useState<'all' | 'mine'>(isAdmin ? 'all' : 'mine');
  const [search, setSearch] = useState(initialQuery);
  const [q, setQ] = useState(initialQuery.trim());
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Product | 'new' | null>(startWithNew ? 'new' : null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Search as you type, without a request per keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isFetching, isError, error } = useGetMyProductsQuery({
    page,
    q: q || undefined,
    scope: isAdmin ? scope : undefined,
  });
  const [deleteProduct, deleteState] = useDeleteProductMutation();
  const products = data?.items ?? [];

  const handleDelete = async (p: Product) => {
    if (!confirm(`Delete "${p.title}"? Shoppers will no longer see it.`)) return;
    setDeleteError(null);
    try {
      await deleteProduct(p.id).unwrap();
    } catch (err) {
      setDeleteError(getApiError(err).message);
    }
  };

  const showingOwn = !isAdmin || scope === 'mine';

  return (
    <section aria-label="Products">
      <SectionHeader
        title={showingOwn ? 'My products' : 'All products'}
        subtitle={
          showingOwn
            ? 'Everything you sell. Edit prices, sizes and stock, or add something new.'
            : 'The whole catalogue, across every seller.'
        }
      >
        <button type="button" onClick={() => setEditing('new')} className={primaryBtn}>
          <Plus className="w-4 h-4" aria-hidden="true" /> Add product
        </button>
      </SectionHeader>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by title or brand"
            aria-label="Search products"
            className={`${inputClass} pl-9`}
          />
        </div>
        {isAdmin && (
          <Segmented
            label="Whose products"
            value={scope}
            onChange={v => {
              setScope(v);
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'All sellers' },
              { value: 'mine', label: 'Mine' },
            ]}
          />
        )}
      </div>

      {deleteError && (
        <p
          role="alert"
          className="mb-3 text-xs font-bold text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200"
        >
          {deleteError}
        </p>
      )}

      <div className={`${cardClass} overflow-hidden`}>
        {isLoading ? (
          <p className="p-6 text-sm text-gray-600 flex items-center gap-2" role="status">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading products…
          </p>
        ) : isError ? (
          <p role="alert" className="p-6 text-sm text-rose-700">
            {getApiError(error).message}
          </p>
        ) : products.length === 0 ? (
          <EmptyState
            icon={<Package className="w-5 h-5" aria-hidden="true" />}
            title={q ? `No products match "${q}"` : 'No products yet'}
            text={
              q ? 'Try another word.' : 'Add your first product and it appears in the store straight away.'
            }
          />
        ) : (
          <div className={`overflow-x-auto transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-[11px] uppercase tracking-wider text-gray-600">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-bold">
                    Product
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-bold">
                    Category
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-bold text-right">
                    Price
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-bold">
                    Stock
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-bold text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {products.map(p => (
                  <tr key={p.id} className="hover:bg-gray-50/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3 min-w-[220px]">
                        <img
                          src={p.images[0]}
                          alt=""
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-10 h-12 object-cover object-top rounded bg-gray-100 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-[10px] font-extrabold uppercase text-gray-500">
                            {p.brand}
                            {isAdmin && scope === 'all' && p.sellerId === userId && (
                              <span className="ml-1.5 px-1.5 py-px rounded bg-rose-50 text-rose-700 normal-case">
                                Yours
                              </span>
                            )}
                          </p>
                          <Link
                            to={`/product/${p.slug}`}
                            className="block font-semibold text-gray-900 hover:text-rose-700 truncate max-w-[280px]"
                          >
                            {p.title}
                          </Link>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-700 whitespace-nowrap">{p.category}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <span className="font-bold text-gray-900 tabular-nums">{formatPrice(p.price)}</span>
                      {p.originalPrice > p.price && (
                        <span className="block text-[11px] text-gray-500 line-through tabular-nums">
                          {formatPrice(p.originalPrice)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StockBadge stock={p.stock} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setEditing(p)}
                          aria-label={`Edit ${p.title}`}
                          className="p-1.5 text-gray-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          disabled={deleteState.isLoading}
                          aria-label={`Delete ${p.title}`}
                          className="p-1.5 text-gray-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data && (
        <Pager
          page={data.meta.page}
          totalPages={data.meta.totalPages}
          total={data.meta.total}
          noun="products"
          onPage={setPage}
        />
      )}

      {editing && (
        <ProductForm product={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
    </section>
  );
};

// ---------------------------------------------------------------------------------------------

const SIZE_PRESETS: { label: string; sizes: string[] }[] = [
  { label: 'Clothing', sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'] },
  { label: 'Waist', sizes: ['28', '30', '32', '34', '36'] },
  { label: 'Shoes (UK)', sizes: ['6', '7', '8', '9', '10', '11'] },
  { label: 'Kids', sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-11Y'] },
  { label: 'One size', sizes: ['One Size'] },
];

const parseSizes = (text: string) => [
  ...new Set(
    text
      .split(',')
      .map(s => s.trim())
      .filter(Boolean),
  ),
];

/** Add / edit form, in a dialog over the dashboard. The API validates everything again. */
const ProductForm: React.FC<{ product: Product | null; onClose: () => void }> = ({ product, onClose }) => {
  const [form, setForm] = useState({
    title: product?.title ?? '',
    brand: product?.brand ?? '',
    category: product?.category ?? ('Men' as Category),
    price: product ? String(product.price) : '',
    originalPrice: product ? String(product.originalPrice) : '',
    stock: product ? String(product.stock) : '20',
    sizes: (product?.sizes ?? ['S', 'M', 'L', 'XL']).join(', '),
    imageUrl: product?.images[0] ?? '',
    description: product?.description ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const [createProduct, createState] = useCreateProductMutation();
  const [updateProduct, updateState] = useUpdateProductMutation();
  const saving = createState.isLoading || updateState.isLoading;

  const set =
    (field: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm(f => ({ ...f, [field]: e.target.value }));

  const price = Number(form.price);
  const mrp = Number(form.originalPrice || form.price);
  const discount = price > 0 && mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    // Quick checks for instant feedback; the server re-validates everything.
    if (!(price > 0)) return setError('Enter a selling price above zero.');
    if (mrp < price) return setError('MRP cannot be lower than the selling price.');
    const stock = Number(form.stock);
    if (!Number.isInteger(stock) || stock < 0) return setError('Stock must be a whole number, 0 or more.');

    const body: ProductInput = {
      title: form.title.trim(),
      brand: form.brand.trim(),
      category: form.category,
      // Keep any extra gallery images; only the main one is edited here.
      images: [form.imageUrl.trim(), ...(product?.images.slice(1) ?? [])],
      price,
      originalPrice: mrp,
      stock,
      sizes: parseSizes(form.sizes),
      description: form.description.trim(),
    };
    try {
      if (product) await updateProduct({ id: product.id, ...body }).unwrap();
      else await createProduct(body).unwrap();
      onClose();
    } catch (err) {
      const apiError = getApiError(err);
      setError(
        apiError.details?.map(d => `${d.path.replace(/^body\./, '')}: ${d.message}`).join(' · ') ||
          apiError.message,
      );
    }
  };

  return (
    <Modal
      onClose={onClose}
      title={product ? 'Edit product' : 'Add product'}
      maxWidth="max-w-2xl"
      className="max-h-[90vh] flex flex-col"
    >
      <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
        <div className="p-4 sm:p-6 border-b border-gray-100">
          <h3 className="text-base font-extrabold text-gray-900">
            {product ? 'Edit product' : 'Add a new product'}
          </h3>
          <p className="text-xs text-gray-600">Changes go live in the store as soon as you save.</p>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-5">
          <div className="space-y-4">
            <div>
              <label htmlFor="pr-title" className={labelClass}>
                Title
              </label>
              <input
                id="pr-title"
                required
                minLength={3}
                maxLength={150}
                value={form.title}
                onChange={set('title')}
                className={inputClass}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pr-brand" className={labelClass}>
                  Brand
                </label>
                <input
                  id="pr-brand"
                  required
                  maxLength={60}
                  value={form.brand}
                  onChange={set('brand')}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="pr-category" className={labelClass}>
                  Category
                </label>
                <select
                  id="pr-category"
                  value={form.category}
                  onChange={set('category')}
                  className={`${inputClass} cursor-pointer`}
                >
                  {CATEGORIES.map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="pr-price" className={labelClass}>
                  Selling price (₹)
                </label>
                <input
                  id="pr-price"
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={form.price}
                  onChange={set('price')}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="pr-mrp" className={labelClass}>
                  MRP (₹)
                </label>
                <input
                  id="pr-mrp"
                  type="number"
                  min={1}
                  step="any"
                  value={form.originalPrice}
                  onChange={set('originalPrice')}
                  placeholder="Same as price"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="pr-stock" className={labelClass}>
                  Stock (units)
                </label>
                <input
                  id="pr-stock"
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={form.stock}
                  onChange={set('stock')}
                  className={inputClass}
                />
              </div>
            </div>
            {discount > 0 && (
              <p className="text-xs font-bold text-emerald-700 -mt-2">Shoppers see {discount}% off.</p>
            )}

            <div>
              <label htmlFor="pr-sizes" className={labelClass}>
                Sizes (comma-separated)
              </label>
              <input
                id="pr-sizes"
                value={form.sizes}
                onChange={set('sizes')}
                placeholder="S, M, L, XL"
                className={inputClass}
              />
              <div className="flex flex-wrap gap-1.5 mt-2" aria-label="Size presets">
                {SIZE_PRESETS.map(p => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setForm(f => ({ ...f, sizes: p.sizes.join(', ') }))}
                    className="px-2 py-1 text-[11px] font-bold rounded-full border border-gray-300 text-gray-700 hover:border-rose-400 hover:text-rose-700 cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="pr-image" className={labelClass}>
                Main image URL
              </label>
              <input
                id="pr-image"
                type="url"
                required
                value={form.imageUrl}
                onChange={set('imageUrl')}
                placeholder="https://…"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="pr-desc" className={labelClass}>
                Description
              </label>
              <textarea
                id="pr-desc"
                rows={3}
                maxLength={2000}
                value={form.description}
                onChange={set('description')}
                className={inputClass}
              />
            </div>
          </div>

          <div className="hidden sm:block">
            <p className={labelClass}>Preview</p>
            <div className="aspect-[3/4] rounded-lg bg-gray-100 overflow-hidden border border-gray-200">
              {form.imageUrl && (
                <img
                  src={form.imageUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              )}
            </div>
            <p className="mt-2 text-[10px] font-extrabold uppercase text-gray-500 truncate">
              {form.brand || 'Brand'}
            </p>
            <p className="text-xs text-gray-800 truncate">{form.title || 'Product title'}</p>
            {price > 0 && (
              <p className="text-xs font-bold text-gray-900">
                {formatPrice(price)}{' '}
                {discount > 0 && <span className="font-semibold text-orange-600">({discount}% OFF)</span>}
              </p>
            )}
          </div>
        </div>

        <div className="p-4 sm:px-6 border-t border-gray-100 space-y-3">
          {error && (
            <p
              role="alert"
              className="text-xs font-bold text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200"
            >
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className={secondaryBtn}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={primaryBtn}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {product ? 'Save changes' : 'Add product'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
