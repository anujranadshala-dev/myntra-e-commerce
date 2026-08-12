import React, { useState } from 'react';
import { Product } from '../../types';
import { X, Heart, ShoppingBag, Star, Truck, ShieldCheck, RefreshCw, CheckCircle2, MapPin, Ruler } from 'lucide-react';
import { toggleWishList } from '@/src/store/slices/wishlistSlice';
import { useAppDispatch, useAppSelector } from '@/src/store/hooks';
import { setSelectedProductPDP } from '@/src/store/slices/productSlice';

interface ProductDetailModalProps {
  product: Product;
  onOpenCart: () => void;
  onAddToCart?: (product: Product, size: string) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onOpenCart,
  onAddToCart,
}) => {
  const [activeImage, setActiveImage] = useState(product.images[0] || '');
  const [selectedSize, setSelectedSize] = useState<string>(product.sizes[0] || 'M');
  const [pincode, setPincode] = useState('560001');
  const [pincodeStatus, setPincodeStatus] = useState<string | null>('Express Delivery Available!');
  const [showSizeGuide, setShowSizeGuide] = useState(false);
  const [addedSuccess, setAddedSuccess] = useState(false);

  const user = useAppSelector(state => state.auth.user);
  const isWishlisted = useAppSelector(state => state.wishlist.itemIds.includes(product.id));
  const dispatch = useAppDispatch();

  const handleToggleWishlist = (product: Product) => {
    if (!user) {
      return;
    }
    dispatch(toggleWishList(product.id));
  };

  const handlePincodeCheck = () => {
    if (pincode.trim().length === 6) {
      setPincodeStatus(`Verified for ${pincode} - Delivery by tomorrow, 4 PM!`);
    } else {
      setPincodeStatus('Please enter a valid 6-digit Indian PIN Code.');
    }
  };

  const handleAdd = () => {
    onAddToCart?.(product, selectedSize);
    setAddedSuccess(true);
    setTimeout(() => {
      setAddedSuccess(false);
      dispatch(setSelectedProductPDP(null)); // Close the modal by resetting the selected product
      onOpenCart();
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full my-8 overflow-hidden shadow-2xl border border-gray-100 relative text-gray-900 font-sans max-h-[90vh] flex flex-col md:flex-row">

        {/* Close Modal Button */}
        <button
          onClick={() => dispatch(setSelectedProductPDP(null))}
          className="absolute top-4 right-4 z-20 w-9 h-9 bg-white/80 hover:bg-white rounded-full flex items-center justify-center shadow-md text-gray-600 hover:text-gray-900 transition-all"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Left Side: Image Gallery */}
        <div className="md:w-1/2 p-6 bg-gray-50 flex flex-col items-center justify-center border-r border-gray-100">
          <div className="w-full aspect-[3/4] rounded-xl overflow-hidden bg-white shadow-inner relative mb-4">
            <img
              src={activeImage || product.images[0]}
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

          {/* Thumbnails */}
          {product.images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto max-w-full pb-2">
              {product.images.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveImage(img)}
                  className={`w-16 h-20 rounded-lg overflow-hidden border-2 transition-all ${activeImage === img ? 'border-rose-600 ring-2 ring-rose-200' : 'border-gray-200 opacity-70 hover:opacity-100'
                    }`}
                >
                  <img src={img} alt="Thumbnail" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Side: Product Details & Purchase Actions */}
        <div className="md:w-1/2 p-6 md:p-8 overflow-y-auto space-y-6">
          <div>
            <h2 className="text-xl font-extrabold text-gray-900 uppercase tracking-tight">{product.brand}</h2>
            <p className="text-sm font-medium text-gray-500 mt-1">{product.title}</p>

            {/* Rating */}
            <div className="mt-3 flex items-center gap-2">
              <span className="bg-emerald-50 text-emerald-800 font-extrabold text-xs px-2.5 py-1 rounded-md border border-emerald-200 flex items-center gap-1">
                {product.rating} <Star className="w-3.5 h-3.5 fill-emerald-600 text-emerald-600" />
              </span>
              <span className="text-xs text-gray-400 font-semibold">({product.ratingsCount} Verified Ratings)</span>
            </div>
          </div>

          <hr className="border-gray-100" />

          {/* Price */}
          <div>
            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-black text-gray-900">₹{product.price}</span>
              {product.originalPrice > product.price && (
                <>
                  <span className="text-sm text-gray-400 line-through">MRP ₹{product.originalPrice}</span>
                  <span className="text-sm font-extrabold text-rose-600">({product.discountPercentage}% OFF)</span>
                </>
              )}
            </div>
            <p className="text-[11px] text-emerald-600 font-bold mt-1">inclusive of all taxes</p>
          </div>

          {/* Size Selector */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-extrabold uppercase text-gray-900">Select Size</span>
              <button
                onClick={() => setShowSizeGuide(!showSizeGuide)}
                className="text-xs font-bold text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Ruler className="w-3.5 h-3.5" /> Size Chart
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {product.sizes.map(size => (
                <button
                  key={size}
                  onClick={() => setSelectedSize(size)}
                  className={`w-12 h-12 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer ${selectedSize === size
                      ? 'border-rose-600 bg-rose-50 text-rose-600 shadow-sm'
                      : 'border-gray-200 text-gray-700 hover:border-gray-400'
                    }`}
                >
                  {size}
                </button>
              ))}
            </div>

            {/* Size Chart Popup */}
            {showSizeGuide && (
              <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 animate-in fade-in">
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

          {/* Action Buttons */}
          <div className="flex gap-3 pt-2">
            <button
              onClick={handleAdd}
              disabled={addedSuccess}
              className={`flex-1 py-3.5 rounded-xl font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer ${addedSuccess
                  ? 'bg-emerald-600 text-white'
                  : 'bg-rose-600 text-white hover:bg-rose-700'
                }`}
            >
              {addedSuccess ? (
                <>
                  <CheckCircle2 className="w-4 h-4" /> Added to Bag
                </>
              ) : (
                <>
                  <ShoppingBag className="w-4 h-4" /> Add to Bag
                </>
              )}
            </button>

            <button
              onClick={() => handleToggleWishlist?.(product)}
              className={`px-5 py-3.5 rounded-xl border-2 font-extrabold text-xs uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer ${isWishlisted
                  ? 'border-rose-500 bg-rose-50 text-rose-600'
                  : 'border-gray-200 text-gray-800 hover:border-rose-500 hover:text-rose-600'
                }`}
            >
              <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current text-rose-600' : ''}`} />
              <span>{isWishlisted ? 'Saved' : 'Wishlist'}</span>
            </button>
          </div>

          {/* Pincode Availability Checker */}
          <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 space-y-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-gray-900 uppercase">
              <Truck className="w-4 h-4 text-rose-600" />
              <span>Delivery Options</span>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <MapPin className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-3" />
                <input
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={e => setPincode(e.target.value)}
                  placeholder="Enter PIN code"
                  className="w-full bg-white border border-gray-200 text-xs rounded-lg pl-8 pr-3 py-2 font-semibold focus:outline-none focus:border-rose-500"
                />
              </div>
              <button
                onClick={handlePincodeCheck}
                className="px-4 py-2 bg-gray-900 text-white text-xs font-bold rounded-lg hover:bg-gray-800 transition-colors cursor-pointer"
              >
                Check
              </button>
            </div>
            {pincodeStatus && (
              <p className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1 mt-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                <span>{pincodeStatus}</span>
              </p>
            )}
          </div>

          {/* Product Specifications Table */}
          {product.specifications && (
            <div className="space-y-2 pt-2 border-t border-gray-100">
              <h4 className="text-xs font-extrabold uppercase text-gray-900">Product Specifications</h4>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {Object.entries(product.specifications).map(([key, val]) => (
                  <div key={key} className="bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                    <span className="text-[10px] uppercase font-bold text-gray-400 block">{key}</span>
                    <span className="font-semibold text-gray-800">{val}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Description */}
          <div className="pt-2 border-t border-gray-100">
            <h4 className="text-xs font-extrabold uppercase text-gray-900 mb-1">Product Description</h4>
            <p className="text-xs text-gray-600 leading-relaxed">{product.description}</p>
          </div>

        </div>

      </div>
    </div>
  );
};
