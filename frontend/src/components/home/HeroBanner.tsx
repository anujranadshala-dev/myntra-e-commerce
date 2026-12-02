import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { Category } from '@/types';

interface HeroBannerProps {
  onSelectCategory?: (category: Category) => void;
}

const BANNERS = [
  {
    id: 1,
    eyebrow: "THE SUMMER COLLECTIVE '24",
    title: 'Vogue',
    titleItalic: 'Redefined',
    subtitle:
      'Discover the intersection of high-street performance and runway aesthetics. Curated for the bold.',
    tag: '50% - 80% OFF',
    category: 'Women' as Category,
    img: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&q=80&w=1200',
  },
  {
    id: 2,
    eyebrow: 'NEW ETHNIC & FESTIVE',
    title: 'Heritage',
    titleItalic: 'Elegance',
    subtitle: 'Contemporary silhouettes meets traditional craftsmanship. Featuring Anouk & Biba exclusives.',
    tag: 'NEW ARRIVALS',
    category: 'Women' as Category,
    img: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&q=80&w=1200',
  },
  {
    id: 3,
    eyebrow: 'SNEAKERHEAD EDIT',
    title: 'Urban',
    titleItalic: 'Velocity',
    subtitle: 'Performance footwear engineered for street style icons. Nike, Adidas, Puma & HRX.',
    tag: 'UP TO 40% OFF',
    category: 'Footwear' as Category,
    img: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&q=80&w=1200',
  },
];

export const HeroBanner: React.FC<HeroBannerProps> = ({ onSelectCategory }) => {
  const [currentIdx, setCurrentIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentIdx(prev => (prev + 1) % BANNERS.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  const banner = BANNERS[currentIdx];

  return (
    <div className="relative w-full bg-white border border-[#eaeaec] overflow-hidden mb-8 font-sans grid grid-cols-1 lg:grid-cols-12 min-h-[420px] shadow-xs">
      {/* Left Editorial Text Column */}
      <div className="lg:col-span-7 p-8 sm:p-12 lg:p-16 flex flex-col justify-center relative z-10 bg-white">
        {/* Soft Background Accent Panel */}
        <div className="absolute top-0 right-0 w-48 h-full bg-[#f5f5f6] z-0 opacity-60 hidden sm:block" />

        <div className="relative z-10 space-y-4">
          <p className="uppercase tracking-[4px] text-xs font-black text-[#d81b55]">{banner.eyebrow}</p>

          <h1 className="font-editorial text-5xl sm:text-6xl md:text-7xl lg:text-8xl font-black text-[#282c3f] leading-[0.9] tracking-tight">
            {banner.title} <br />
            <span className="font-normal italic text-[#d81b55]">{banner.titleItalic}</span>
          </h1>

          <p className="max-w-md text-xs sm:text-sm text-[#696b79] leading-relaxed font-medium pt-1">
            {banner.subtitle}
          </p>

          <div className="pt-4 flex items-center gap-4">
            <button
              onClick={() => onSelectCategory?.(banner.category)}
              className="bg-[#282c3f] hover:bg-[#d81b55] text-white px-8 py-4 text-xs font-black tracking-[1.5px] uppercase transition-colors cursor-pointer flex items-center gap-3 shadow-md"
            >
              <span>EXPLORE COLLECTION</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#c2410c] bg-amber-50 px-3 py-1.5 border border-amber-200">
              {banner.tag}
            </span>
          </div>
        </div>

        {/* Thumbnail Preview strip */}
        <div className="mt-8 flex gap-3 relative z-10">
          {BANNERS.map((b, idx) => (
            <button
              key={b.id}
              onClick={() => setCurrentIdx(idx)}
              className={`w-14 h-18 overflow-hidden transition-all border-2 ${
                currentIdx === idx
                  ? 'border-[#d81b55] scale-105 shadow-md'
                  : 'border-[#eaeaec] opacity-60 hover:opacity-100'
              }`}
            >
              <img
                src={b.img}
                alt={b.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      </div>

      {/* Right Hero Feature Image Column */}
      <div className="lg:col-span-5 relative min-h-[300px] lg:min-h-full bg-[#f5f5f6] border-t lg:border-t-0 lg:border-l border-[#eaeaec] overflow-hidden group">
        <img
          src={banner.img}
          alt={banner.title}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-top transition-transform duration-700 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#282c3f]/40 via-transparent to-transparent" />

        {/* Navigation Arrows */}
        <div className="absolute bottom-4 right-4 flex gap-2 z-20">
          <button
            onClick={() => setCurrentIdx((currentIdx - 1 + BANNERS.length) % BANNERS.length)}
            aria-label="Previous banner"
            className="w-10 h-10 bg-white/90 hover:bg-white text-[#282c3f] flex items-center justify-center border border-[#eaeaec] shadow-sm transition-all"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            onClick={() => setCurrentIdx((currentIdx + 1) % BANNERS.length)}
            aria-label="Next banner"
            className="w-10 h-10 bg-white/90 hover:bg-white text-[#282c3f] flex items-center justify-center border border-[#eaeaec] shadow-sm transition-all"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
