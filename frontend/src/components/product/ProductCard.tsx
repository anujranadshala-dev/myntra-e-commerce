import React, { useState } from 'react';
import { Heart, Star, ShoppingBag, Check } from 'lucide-react';
import { Product } from '../../types';
import { useAppDispatch, useAppSelector } from '@/src/store/hooks';
import { toggleWishList } from '@/src/store/slices/wishlistSlice';

interface ProductCardProps {
  product: Product;
  onQuickView: (product: Product) => void;
  onAddToCart?: (product: Product, size: string) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onQuickView,
  onAddToCart,
}) => {
  const [currentImgIndex, setCurrentImgIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [selectedSize, setSelectedSize] = useState<string>(product.sizes[0] || 'M');
  const [addedSuccess, setAddedSuccess] = useState(false);

  const wishlistIds = useAppSelector(state => state.wishlist.itemIds);
  const isWishlisted = wishlistIds.includes(product.id);
  const user = useAppSelector(state => state.auth.user);
  const dispatch = useAppDispatch();

     const handleToggleWishlist = (product: Product) => {
      if (!user) {
        return;
      }
      dispatch(toggleWishList(product.id));
    };


  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    onAddToCart?.(product, selectedSize);
    setAddedSuccess(true);
    setTimeout(() => setAddedSuccess(false), 2000);
  };

  return (
    <div
      className="editorial-card group relative bg-white border border-[#eaeaec] overflow-hidden cursor-pointer flex flex-col h-full"
      onClick={() => onQuickView(product)}
      onMouseEnter={() => {
        setIsHovered(true);
        if (product.images.length > 1) setCurrentImgIndex(1);
      }}
      onMouseLeave={() => {
        setIsHovered(false);
        setCurrentImgIndex(0);
      }}
    >
      {/* Image Container */}
      <div className="relative aspect-[3/4] bg-[#f5f5f6] overflow-hidden">
        <img
          src={product.images[currentImgIndex] || product.images[0]}
          alt={product.title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
        />

        {/* Wishlist Heart Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleToggleWishlist?.(product);
          }}
          className={`absolute top-3 right-3 w-8 h-8 flex items-center justify-center transition-all shadow-xs ${
            isWishlisted
              ? 'bg-[#ff3f6c] text-white'
              : 'bg-white/90 backdrop-blur-sm text-[#282c3f] hover:text-[#ff3f6c] hover:bg-white'
          }`}
          title={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
        >
          <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
        </button>

        {/* Trending Badge */}
        {product.isTrending && (
          <span className="absolute top-3 left-3 bg-[#ff3f6c] text-white font-extrabold text-[9px] uppercase tracking-widest px-2 py-0.5 shadow-xs">
            Editorial Pick
          </span>
        )}

        {/* Rating Badge */}
        <div className="absolute bottom-3 left-3 bg-white/90 backdrop-blur-sm px-2 py-1 flex items-center gap-1 text-[11px] font-extrabold text-[#282c3f] border border-[#eaeaec]">
          <span>{product.rating}</span>
          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
          <span className="text-[#9496a2] font-normal">|</span>
          <span className="text-[#696b79] font-medium">{product.ratingsCount}</span>
        </div>

        {/* Quick Size Selector on Hover */}
        {isHovered && (
          <div
            className="absolute inset-x-0 bottom-0 bg-white/95 backdrop-blur-md p-3 border-t border-[#eaeaec] animate-in fade-in slide-in-from-bottom-2 duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#9496a2]">Select Size</span>
              <button
                onClick={handleQuickAdd}
                disabled={addedSuccess}
                className={`px-3 py-1 text-xs font-black tracking-wider uppercase transition-all flex items-center gap-1 cursor-pointer ${
                  addedSuccess
                    ? 'bg-emerald-700 text-white'
                    : 'bg-[#ff3f6c] hover:bg-[#282c3f] text-white'
                }`}
              >
                {addedSuccess ? (
                  <>
                    <Check className="w-3 h-3" /> Added
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-3 h-3" /> Add to Bag
                  </>
                )}
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {product.sizes.map(sz => (
                <button
                  key={sz}
                  onClick={() => setSelectedSize(sz)}
                  className={`px-2 py-0.5 text-[10px] font-extrabold border transition-colors ${
                    selectedSize === sz
                      ? 'border-[#ff3f6c] bg-rose-50 text-[#ff3f6c]'
                      : 'border-[#eaeaec] text-[#282c3f] hover:border-[#282c3f]'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Card Details */}
      <div className="p-3.5 flex flex-col flex-1 justify-between bg-white">
        <div>
          <h3 className="font-extrabold text-xs uppercase tracking-wider text-[#282c3f] truncate">
            {product.brand}
          </h3>
          <p className="text-xs text-[#696b79] font-medium truncate mt-0.5">
            {product.title}
          </p>
        </div>

        {/* Pricing */}
        <div className="mt-3 flex items-center gap-2">
          <span className="font-black text-sm text-[#282c3f]">₹{product.price}</span>
          {product.originalPrice > product.price && (
            <>
              <span className="text-xs text-[#9496a2] line-through font-medium">₹{product.originalPrice}</span>
              <span className="text-[11px] font-extrabold text-[#ff3f6c]">
                ({product.discountPercentage}% OFF)
              </span>
            </>
          )}
        </div>
      </div>

    </div>
  );
};
