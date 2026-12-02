import React, { memo, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Heart, Star, ShoppingBag, Check } from 'lucide-react';
import { Product } from '@/types';
import { useIsWishlisted, useShopActions } from '@/hooks/useShopActions';
import { formatPrice } from '@/utils/format';
import { ProductImage } from '@/components/ui/ProductImage';

interface ProductCardProps {
  product: Product;
}

const ADDED_FEEDBACK_MS = 2000;

/** Memoized: the grid re-renders on every filter change, but each card's props rarely change. */
export const ProductCard: React.FC<ProductCardProps> = memo(({ product }) => {
  const [isHovered, setIsHovered] = useState(false);
  const [selectedSize, setSelectedSize] = useState<string>(product.sizes[0] ?? 'M');
  const [addedSuccess, setAddedSuccess] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const isWishlisted = useIsWishlisted(product.id);
  const { addItemToCart, toggleWishlistItem } = useShopActions();

  // Clear the "Added" state with a timer that's cleaned up if the card unmounts.
  useEffect(() => {
    if (!addedSuccess && !addError) return;
    const t = setTimeout(() => {
      setAddedSuccess(false);
      setAddError(null);
    }, ADDED_FEEDBACK_MS);
    return () => clearTimeout(t);
  }, [addedSuccess, addError]);

  const handleQuickAdd = async () => {
    setAdding(true);
    const result = await addItemToCart(product, selectedSize);
    setAdding(false);
    if (result.ok) setAddedSuccess(true);
    else if (result.message) setAddError(result.message);
  };

  const imageSrc = (isHovered && product.images[1]) || product.images[0];

  return (
    <article
      className="editorial-card group relative bg-white border border-[#eaeaec] overflow-hidden flex flex-col h-full"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Image Container */}
      <div className="relative aspect-[3/4] bg-[#f5f5f6] overflow-hidden">
        <Link to={`/product/${product.slug}`} aria-label={`${product.brand} ${product.title}`}>
          <ProductImage
            src={imageSrc}
            alt={product.title}
            brand={product.brand}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
          />
        </Link>

        <button
          onClick={() => toggleWishlistItem(product)}
          aria-pressed={isWishlisted}
          aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
          className={`absolute top-3 right-3 w-8 h-8 flex items-center justify-center transition-all shadow-xs cursor-pointer ${
            isWishlisted
              ? 'bg-[#d81b55] text-white'
              : 'bg-white/90 backdrop-blur-sm text-[#282c3f] hover:text-[#d81b55] hover:bg-white'
          }`}
        >
          <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
        </button>

        {product.isTrending && (
          <span className="absolute top-3 left-3 bg-[#d81b55] text-white font-extrabold text-[9px] uppercase tracking-widest px-2 py-0.5 shadow-xs">
            Editorial Pick
          </span>
        )}

        <div className="absolute bottom-3 left-3 bg-white/90 backdrop-blur-sm px-2 py-1 flex items-center gap-1 text-[11px] font-extrabold text-[#282c3f] border border-[#eaeaec]">
          <span>{product.rating}</span>
          <Star className="w-3 h-3 fill-amber-400 text-amber-400" aria-label="stars" />
          <span className="text-[#696b79] font-normal" aria-hidden="true">
            |
          </span>
          <span className="text-[#696b79] font-medium">{product.ratingsCount}</span>
        </div>

        {/* Quick Size Selector. Shown on hover, and also on keyboard focus for accessibility. */}
        <div
          className={`absolute inset-x-0 bottom-0 bg-white/95 backdrop-blur-md p-3 border-t border-[#eaeaec] transition-all duration-200 focus-within:opacity-100 focus-within:translate-y-0 ${
            isHovered
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-2 pointer-events-none focus-within:pointer-events-auto'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-[#696b79]">
              Select Size
            </span>
            <button
              onClick={handleQuickAdd}
              disabled={addedSuccess || adding}
              className={`px-3 py-1 text-xs font-black tracking-wider uppercase transition-all flex items-center gap-1 cursor-pointer ${
                addedSuccess ? 'bg-emerald-700 text-white' : 'bg-[#d81b55] hover:bg-[#282c3f] text-white'
              }`}
            >
              {addedSuccess ? (
                <>
                  <Check className="w-3 h-3" aria-hidden="true" /> Added
                </>
              ) : (
                <>
                  <ShoppingBag className="w-3 h-3" aria-hidden="true" /> Add to Bag
                </>
              )}
            </button>
          </div>
          {addError && (
            <p role="alert" className="text-[10px] font-bold text-rose-700 mb-1">
              {addError}
            </p>
          )}
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Size">
            {product.sizes.map(sz => (
              <button
                key={sz}
                role="radio"
                aria-checked={selectedSize === sz}
                onClick={() => setSelectedSize(sz)}
                className={`px-2 py-0.5 text-[10px] font-extrabold border transition-colors cursor-pointer ${
                  selectedSize === sz
                    ? 'border-[#d81b55] bg-rose-50 text-[#d81b55]'
                    : 'border-[#eaeaec] text-[#282c3f] hover:border-[#282c3f]'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Card Details */}
      <Link to={`/product/${product.slug}`} className="p-3.5 flex flex-col flex-1 justify-between bg-white">
        <div>
          <h3 className="font-extrabold text-xs uppercase tracking-wider text-[#282c3f] truncate">
            {product.brand}
          </h3>
          <p className="text-xs text-[#696b79] font-medium truncate mt-0.5">{product.title}</p>
        </div>

        <div className="mt-3 flex items-center gap-2 flex-wrap">
          <span className="font-black text-sm text-[#282c3f]">{formatPrice(product.price)}</span>
          {product.originalPrice > product.price && (
            <>
              <span className="text-xs text-[#696b79] line-through font-medium">
                {formatPrice(product.originalPrice)}
              </span>
              <span className="text-[11px] font-extrabold text-[#d81b55]">
                ({product.discountPercentage}% OFF)
              </span>
            </>
          )}
        </div>
      </Link>
    </article>
  );
});
ProductCard.displayName = 'ProductCard';
