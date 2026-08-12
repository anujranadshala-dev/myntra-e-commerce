import React from 'react';
import { Product } from '../../types';
import { Heart, X, Trash2, ShoppingBag, Star, ArrowRight } from 'lucide-react';

import { useAppSelector, useAppDispatch } from '../../store/hooks';
import { setIsWishlistOpen, toggleWishList } from '../../store/slices/wishlistSlice';


interface WishlistModalProps {
  // isOpen: boolean;
  // onClose: () => void;
  onOpenCart: () => void;
  wishlist: Product[];
  // onRemoveFromWishlist: (productId: string) => void;
  onAddToCart: (product: Product, size: string) => void;
}

export const WishlistModal: React.FC<WishlistModalProps> = ({
  // isOpen,
  // onClose,
  onOpenCart,
  wishlist,
  // onRemoveFromWishlist,
  onAddToCart,
}) => {
  const isOpen = useAppSelector(state => state.wishlist.isWishlistOpen);
  const dispatch = useAppDispatch();


  if (!isOpen) return null;

  const handleMoveToBag = (product: Product) => {
    const defaultSize = product.sizes[0] || 'M';
    onAddToCart(product, defaultSize);
    // onRemoveFromWishlist(product.id);
    dispatch(toggleWishList(product.id));
    // onClose();
    // onOpenCart();
  };


  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto font-sans">
      <div className="bg-white rounded-2xl max-w-3xl w-full my-8 overflow-hidden shadow-2xl border border-gray-100 relative text-gray-900 max-h-[90vh] flex flex-col">
        
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <Heart className="w-5 h-5 text-rose-600 fill-rose-600" />
            <h2 className="text-base font-extrabold text-gray-900 uppercase tracking-tight">
              My Wishlist <span className="text-xs text-rose-600">({wishlist.length} Items)</span>
            </h2>
          </div>
          <button onClick={() => dispatch(setIsWishlistOpen(false))} className="p-1 text-gray-400 hover:text-gray-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {wishlist.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto">
                <Heart className="w-8 h-8" />
              </div>
              <h3 className="text-sm font-extrabold text-gray-900 uppercase">Your Wishlist is Empty</h3>
              <p className="text-xs text-gray-500">Save your favorite fashion items here to buy them later.</p>
              <button
                onClick={() => dispatch(setIsWishlistOpen(false))}
                className="px-6 py-2.5 bg-rose-600 text-white font-bold text-xs uppercase tracking-wider rounded-lg shadow hover:bg-rose-700 cursor-pointer"
              >
                Explore Products
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {wishlist.map((product: Product) => (
                <div key={product.id} className="bg-white border border-gray-100 rounded-xl overflow-hidden shadow-sm flex flex-col justify-between group">
                  <div className="relative aspect-[3/4] bg-gray-100">
                    <img
                      src={product.images[0]}
                      alt={product.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                    <button
                      onClick={() => dispatch(toggleWishList(product.id))}
                      className="absolute top-2 right-2 w-7 h-7 bg-white/90 hover:bg-white text-gray-500 hover:text-rose-600 rounded-full flex items-center justify-center shadow"
                      title="Remove"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-3 flex flex-col justify-between flex-1 space-y-2">
                    <div>
                      <h4 className="font-extrabold text-xs uppercase text-gray-900 truncate">{product.brand}</h4>
                      <p className="text-[11px] text-gray-500 font-medium truncate">{product.title}</p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="font-bold text-xs text-gray-900">₹{product.price}</span>
                        {product.originalPrice > product.price && (
                          <span className="text-[10px] text-gray-400 line-through">₹{product.originalPrice}</span>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => handleMoveToBag(product)}
                      className="w-full py-2 bg-rose-600 text-white font-bold text-[11px] uppercase tracking-wider rounded-lg hover:bg-rose-700 transition-colors flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Move To Bag</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
