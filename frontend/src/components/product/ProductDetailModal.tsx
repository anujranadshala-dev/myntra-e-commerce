import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  X,
  Heart,
  ShoppingBag,
  Star,
  Truck,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Ruler,
  ArrowRight,
  PackageX,
  Loader2,
} from 'lucide-react';
import { Product } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { useAppDispatch } from '@/store/hooks';
import { useGetProductQuery } from '@/api/productsApi';
import { setIsCartOpen } from '@/store/slices/uiSlice';
import { useIsWishlisted, useShopActions } from '@/hooks/useShopActions';
import { formatPrice } from '@/utils/format';

const PINCODE_REGEX = /^[1-9]\d{5}$/;

/** Route component for /product/:productId (accepts an id or a slug, e.g. /product/nike-running-shoes-3fa9c1). */
export const ProductDetailModal: React.FC = () => {
  const { productId } = useParams();
  const navigate = useNavigate();
  const { data: product, isLoading } = useGetProductQuery(productId!, { skip: !productId });
  const close = () => navigate('/');

  if (isLoading) {
    return (
      <Modal onClose={close} title="Loading product" maxWidth="max-w-md">
        <div className="p-16 flex justify-center" role="status">
          <Loader2 className="w-8 h-8 animate-spin text-rose-600" aria-label="Loading" />
        </div>
      </Modal>
    );
  }

  if (!product) {
    return (
      <Modal onClose={close} title="Product not found" maxWidth="max-w-md">
        <div className="p-10 text-center space-y-4">
          <PackageX className="w-10 h-10 text-rose-500 mx-auto" aria-hidden="true" />
          <p className="text-sm font-extrabold uppercase">This product is no longer available</p>
          <button
            onClick={close}
            className="px-6 py-2.5 bg-rose-600 text-white font-bold text-xs uppercase rounded-lg hover:bg-rose-700"
          >
            Continue Shopping
          </button>
        </div>
      </Modal>
    );
  }

  // `key` resets all local state (selected size, image) when navigating between products.
  return <ProductDetail key={product.id} product={product} onClose={close} />;
};

const ProductDetail: React.FC<{ product: Product; onClose: () => void }> = ({ product, onClose }) => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const isWishlisted = useIsWishlisted(product.id);
  const { addItemToCart, toggleWishlistItem } = useShopActions();

  const [activeImage, setActiveImage] = useState(product.images[0] ?? '');
  const [selectedSize, setSelectedSize] = useState<string | null>(
    product.sizes.length === 1 ? product.sizes[0] : null,
  );
  const [sizeError, setSizeError] = useState(false);
  const [pincode, setPincode] = useState('');
  const [pincodeStatus, setPincodeStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [showSizeGuide, setShowSizeGuide] = useState(false);
  const [addedToBag, setAddedToBag] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const handlePincodeCheck = (e: React.FormEvent) => {
    e.preventDefault();
    setPincodeStatus(
      PINCODE_REGEX.test(pincode)
        ? { ok: true, text: `Delivery available to ${pincode}. Get it within 2-4 days.` }
        : { ok: false, text: 'Please enter a valid 6-digit PIN code.' },
    );
  };

  const handleAdd = async () => {
    // Like Myntra, require an explicit size choice instead of silently picking the first one.
    if (!selectedSize) {
      setSizeError(true);
      return;
    }
    setAdding(true);
    setAddError(null);
    const result = await addItemToCart(product, selectedSize);
    setAdding(false);
    if (result.ok) setAddedToBag(true);
    else if (result.message) setAddError(result.message);
  };

  const goToBag = () => {
    navigate('/');
    dispatch(setIsCartOpen(true));
  };

  return (
    <Modal
      onClose={onClose}
      title={`${product.brand} ${product.title}`}
      maxWidth="max-w-4xl"
      className="max-h-[90vh] flex flex-col md:flex-row"
    >
      <button
        onClick={onClose}
        aria-label="Close product details"
        className="absolute top-4 right-4 z-20 w-9 h-9 bg-white/80 hover:bg-white rounded-full flex items-center justify-center shadow-md text-gray-600 hover:text-gray-900 transition-all"
      >
        <X className="w-5 h-5" />
      </button>

      {/* Image Gallery */}
      <div className="md:w-1/2 p-6 bg-gray-50 flex flex-col items-center justify-center border-r border-gray-100">
        <div className="w-full aspect-[3/4] rounded-xl overflow-hidden bg-white shadow-inner relative mb-4">
          <img
            src={activeImage}
            alt={product.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top"
          />
          {product.discountPercentage > 0 && (
            <span className="absolute top-3 left-3 bg-rose-600 text-white font-extrabold text-xs px-2.5 py-1 rounded shadow">
              {product.discountPercentage}% OFF
            </span>
          )}
        </div>

        {product.images.length > 1 && (
          <div className="flex gap-3 overflow-x-auto max-w-full pb-2">
            {product.images.map((img, idx) => (
              <button
                key={img}
                onClick={() => setActiveImage(img)}
                aria-label={`View image ${idx + 1}`}
                aria-pressed={activeImage === img}
                className={`w-16 h-20 shrink-0 rounded-lg overflow-hidden border-2 transition-all ${
                  activeImage === img
                    ? 'border-rose-600 ring-2 ring-rose-200'
                    : 'border-gray-200 opacity-70 hover:opacity-100'
                }`}
              >
                <img
                  src={img}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Details */}
      <div className="md:w-1/2 p-6 md:p-8 overflow-y-auto space-y-6">
        <div>
          <h1 className="text-xl font-extrabold text-gray-900 uppercase tracking-tight">{product.brand}</h1>
          <p className="text-sm font-medium text-gray-500 mt-1">{product.title}</p>
          <div className="mt-3 flex items-center gap-2">
            <span className="bg-emerald-50 text-emerald-800 font-extrabold text-xs px-2.5 py-1 rounded-md border border-emerald-200 flex items-center gap-1">
              {product.rating}{' '}
              <Star className="w-3.5 h-3.5 fill-emerald-600 text-emerald-600" aria-label="stars" />
            </span>
            <span className="text-xs text-gray-400 font-semibold">
              ({product.ratingsCount.toLocaleString('en-IN')} Ratings)
            </span>
          </div>
        </div>

        <hr className="border-gray-100" />

        {/* Price */}
        <div>
          <div className="flex items-baseline gap-3 flex-wrap">
            <span className="text-2xl font-black text-gray-900">{formatPrice(product.price)}</span>
            {product.originalPrice > product.price && (
              <>
                <span className="text-sm text-gray-400 line-through">
                  MRP {formatPrice(product.originalPrice)}
                </span>
                <span className="text-sm font-extrabold text-rose-600">
                  ({product.discountPercentage}% OFF)
                </span>
              </>
            )}
          </div>
          <p className="text-[11px] text-emerald-600 font-bold mt-1">inclusive of all taxes</p>
        </div>

        {/* Size Selector */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <span id="size-label" className="text-xs font-extrabold uppercase text-gray-900">
              Select Size
            </span>
            <button
              onClick={() => setShowSizeGuide(open => !open)}
              aria-expanded={showSizeGuide}
              className="text-xs font-bold text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Ruler className="w-3.5 h-3.5" aria-hidden="true" /> Size Chart
            </button>
          </div>

          <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="size-label">
            {product.sizes.map(size => (
              <button
                key={size}
                role="radio"
                aria-checked={selectedSize === size}
                onClick={() => {
                  setSelectedSize(size);
                  setSizeError(false);
                  setAddedToBag(false);
                }}
                className={`min-w-12 h-12 px-2 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer ${
                  selectedSize === size
                    ? 'border-rose-600 bg-rose-50 text-rose-600 shadow-sm'
                    : sizeError
                      ? 'border-rose-300 text-gray-700'
                      : 'border-gray-200 text-gray-700 hover:border-gray-400'
                }`}
              >
                {size}
              </button>
            ))}
          </div>
          {sizeError && (
            <p role="alert" className="text-[11px] font-bold text-rose-600 mt-2">
              Please select a size
            </p>
          )}

          {showSizeGuide && (
            <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
              <p className="font-bold mb-1">Garment Measurement Guide (Inches):</p>
              <div className="grid grid-cols-4 gap-2 text-[11px] font-medium text-amber-800">
                <div>S: Chest 38"</div>
                <div>M: Chest 40"</div>
                <div>L: Chest 42"</div>
                <div>XL: Chest 44"</div>
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-2">
          {addedToBag ? (
            <button
              onClick={goToBag}
              className="flex-1 py-3.5 rounded-xl font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Go to Bag{' '}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              onClick={handleAdd}
              disabled={adding || product.stock === 0}
              className="flex-1 py-3.5 rounded-xl font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer bg-rose-600 text-white hover:bg-rose-700"
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" /> Add to Bag
            </button>
          )}

          <button
            onClick={() => toggleWishlistItem(product)}
            aria-pressed={isWishlisted}
            className={`px-5 py-3.5 rounded-xl border-2 font-extrabold text-xs uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer ${
              isWishlisted
                ? 'border-rose-500 bg-rose-50 text-rose-600'
                : 'border-gray-200 text-gray-800 hover:border-rose-500 hover:text-rose-600'
            }`}
          >
            <Heart
              className={`w-4 h-4 ${isWishlisted ? 'fill-current text-rose-600' : ''}`}
              aria-hidden="true"
            />
            <span>{isWishlisted ? 'Wishlisted' : 'Wishlist'}</span>
          </button>
        </div>

        {addError && (
          <p role="alert" className="text-xs font-bold text-rose-600 -mt-3">
            {addError}
          </p>
        )}
        {product.stock === 0 && (
          <p className="text-xs font-bold text-gray-500 -mt-3">Currently out of stock</p>
        )}

        {/* Pincode Checker */}
        <form
          onSubmit={handlePincodeCheck}
          className="bg-gray-50 p-4 rounded-xl border border-gray-100 space-y-2"
        >
          <div className="flex items-center gap-2 text-xs font-extrabold text-gray-900 uppercase">
            <Truck className="w-4 h-4 text-rose-600" aria-hidden="true" />
            <span>Delivery Options</span>
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <MapPin className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-3" aria-hidden="true" />
              <input
                type="text"
                inputMode="numeric"
                aria-label="PIN code"
                maxLength={6}
                value={pincode}
                onChange={e => setPincode(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter PIN code"
                className="w-full bg-white border border-gray-200 text-xs rounded-lg pl-8 pr-3 py-2 font-semibold focus:outline-none focus:border-rose-500"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-gray-900 text-white text-xs font-bold rounded-lg hover:bg-gray-800 transition-colors cursor-pointer"
            >
              Check
            </button>
          </div>
          {pincodeStatus && (
            <p
              role="status"
              className={`text-[11px] font-semibold flex items-center gap-1 mt-1 ${
                pincodeStatus.ok ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              {pincodeStatus.ok ? (
                <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
              )}
              <span>{pincodeStatus.text}</span>
            </p>
          )}
        </form>

        {product.specifications && (
          <div className="space-y-2 pt-2 border-t border-gray-100">
            <h2 className="text-xs font-extrabold uppercase text-gray-900">Product Specifications</h2>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              {Object.entries(product.specifications).map(([key, val]) => (
                <div key={key} className="bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                  <dt className="text-[10px] uppercase font-bold text-gray-400">{key}</dt>
                  <dd className="font-semibold text-gray-800">{val}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        <div className="pt-2 border-t border-gray-100">
          <h2 className="text-xs font-extrabold uppercase text-gray-900 mb-1">Product Description</h2>
          <p className="text-xs text-gray-600 leading-relaxed">{product.description}</p>
        </div>
      </div>
    </Modal>
  );
};
