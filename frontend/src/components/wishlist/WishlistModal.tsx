import React from 'react';
import { Link, useNavigate } from 'react-router';
import { Heart, X, Trash2, ShoppingBag } from 'lucide-react';
import { Product } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { useShopActions, useWishlist } from '@/hooks/useShopActions';
import { formatPrice } from '@/utils/format';

/** Route component for /wishlist. */
export const WishlistModal: React.FC = () => {
  const navigate = useNavigate();
  const { data, isLoading } = useWishlist();
  const wishlist = data?.products ?? [];
  const { addItemToCart, toggleWishlistItem } = useShopActions();

  const close = () => navigate('/');

  const handleMoveToBag = (product: Product) => {
    // A size is required. Only skip the size picker when there's exactly one option.
    if (product.sizes.length === 1) {
      void addItemToCart(product, product.sizes[0]).then(r => r.ok && toggleWishlistItem(product));
    } else {
      navigate(`/product/${product.slug}`);
    }
  };

  return (
    <Modal onClose={close} title="My wishlist" maxWidth="max-w-3xl" className="max-h-[90vh] flex flex-col">
      {/* Header */}
      <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-white">
        <div className="flex items-center gap-2">
          <Heart className="w-5 h-5 text-rose-600 fill-rose-600" aria-hidden="true" />
          <p className="text-base font-extrabold text-gray-900 uppercase tracking-tight">
            My Wishlist <span className="text-xs text-rose-600">({wishlist.length} Items)</span>
          </p>
        </div>
        <button
          onClick={close}
          aria-label="Close wishlist"
          className="p-1 text-gray-400 hover:text-gray-700 rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Content */}
      <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
        {isLoading ? (
          <p className="py-16 text-center text-xs text-gray-500">Loading…</p>
        ) : wishlist.length === 0 ? (
          <div className="py-16 text-center space-y-4">
            <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto">
              <Heart className="w-8 h-8" aria-hidden="true" />
            </div>
            <p className="text-sm font-extrabold text-gray-900 uppercase">Your Wishlist is Empty</p>
            <p className="text-xs text-gray-500">Save your favorite fashion items here to buy them later.</p>
            <button
              onClick={close}
              className="px-6 py-2.5 bg-rose-600 text-white font-bold text-xs uppercase tracking-wider rounded-lg shadow hover:bg-rose-700 cursor-pointer"
            >
              Explore Products
            </button>
          </div>
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {wishlist.map(product => (
              <li
                key={product.id}
                className="bg-white border border-gray-100 rounded-xl overflow-hidden shadow-sm flex flex-col justify-between group"
              >
                <div className="relative aspect-[3/4] bg-gray-100">
                  <Link to={`/product/${product.slug}`}>
                    <img
                      src={product.images[0]}
                      alt={product.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </Link>
                  <button
                    onClick={() => toggleWishlistItem(product)}
                    aria-label={`Remove ${product.title} from wishlist`}
                    className="absolute top-2 right-2 w-7 h-7 bg-white/90 hover:bg-white text-gray-500 hover:text-rose-600 rounded-full flex items-center justify-center shadow"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-3 flex flex-col justify-between flex-1 space-y-2">
                  <div>
                    <p className="font-extrabold text-xs uppercase text-gray-900 truncate">{product.brand}</p>
                    <p className="text-[11px] text-gray-500 font-medium truncate">{product.title}</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="font-bold text-xs text-gray-900">{formatPrice(product.price)}</span>
                      {product.originalPrice > product.price && (
                        <span className="text-[10px] text-gray-400 line-through">
                          {formatPrice(product.originalPrice)}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => handleMoveToBag(product)}
                    className="w-full py-2 bg-rose-600 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg hover:bg-rose-700 transition-colors flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Move To Bag</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
};
