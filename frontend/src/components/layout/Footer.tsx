import React from 'react';
import { Link } from 'react-router';
import { ShieldCheck, RefreshCw, Truck, Award } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-gray-50 border-t border-gray-200 pt-12 pb-8 font-sans text-xs text-gray-600">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Features / Guarantee Badges */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 pb-12 border-b border-gray-200 text-center md:text-left">
          <div className="flex items-center gap-3 justify-center md:justify-start">
            <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center text-rose-700 shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-gray-900 text-xs">100% ORIGINAL</p>
              <p className="text-[11px] text-gray-500">guarantee for all products at myntra.com</p>
            </div>
          </div>

          <div className="flex items-center gap-3 justify-center md:justify-start">
            <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center text-rose-700 shrink-0">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-gray-900 text-xs">Return within 14days</p>
              <p className="text-[11px] text-gray-500">of receiving your order</p>
            </div>
          </div>

          <div className="flex items-center gap-3 justify-center md:justify-start">
            <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center text-rose-700 shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-gray-900 text-xs">FREE SHIPPING</p>
              <p className="text-[11px] text-gray-500">On all orders above ₹999</p>
            </div>
          </div>

          <div className="flex items-center gap-3 justify-center md:justify-start">
            <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center text-rose-700 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-gray-900 text-xs">100% SECURE CHECKOUT</p>
              <p className="text-[11px] text-gray-500">Powered by Razorpay & Stripe</p>
            </div>
          </div>
        </div>

        {/* Footer Links Columns */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 py-10">
          <div>
            <h4 className="font-extrabold text-gray-900 uppercase text-xs tracking-wider mb-4">
              Online Shopping
            </h4>
            <ul className="space-y-2 text-gray-500 font-medium text-[11px]">
              <li>
                <a href="#" className="hover:text-rose-700 transition-colors">
                  Men's Fashion
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-rose-700 transition-colors">
                  Women's Ethnic & Western
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-rose-700 transition-colors">
                  Kids Wear
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-rose-700 transition-colors">
                  Home & Living
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-rose-700 transition-colors">
                  Beauty & Cosmetics
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-rose-700 transition-colors">
                  Gift Cards
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-extrabold text-gray-900 uppercase text-xs tracking-wider mb-4">
              Customer Policies
            </h4>
            <ul className="space-y-2 text-gray-500 font-medium text-[11px]">
              <li>
                <a href="#" className="hover:text-rose-700 transition-colors">
                  Contact Us
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-rose-700 transition-colors">
                  FAQ & Help
                </a>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-rose-700 transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <a href="#" className="hover:text-rose-700 transition-colors">
                  T&C
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-rose-700 transition-colors">
                  Terms Of Use
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-rose-700 transition-colors">
                  Track Orders
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-rose-700 transition-colors">
                  Shipping & Returns
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-extrabold text-gray-900 uppercase text-xs tracking-wider mb-4">
              Top Fashion Brands
            </h4>
            <ul className="space-y-2 text-gray-500 font-medium text-[11px]">
              <li>Roadster | HRX | Nike</li>
              <li>Anouk | Levi's | Biba</li>
              <li>W | Home Centre | MacCarron</li>
              <li>Puma | Adidas | Flying Machine</li>
            </ul>
          </div>

          <div>
            <h4 className="font-extrabold text-gray-900 uppercase text-xs tracking-wider mb-4">
              Experience Myntra App
            </h4>
            <p className="text-gray-500 text-[11px] mb-3">
              Download the app for exclusive app-only offers & rewards.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="bg-gray-900 text-white px-3 py-1.5 rounded text-[10px] font-bold text-center cursor-pointer hover:bg-gray-800">
                Google Play Store
              </div>
              <div className="bg-gray-900 text-white px-3 py-1.5 rounded text-[10px] font-bold text-center cursor-pointer hover:bg-gray-800">
                Apple App Store
              </div>
            </div>
          </div>
        </div>

        {/* Bottom copyright */}
        <div className="pt-6 border-t border-gray-200 text-center text-gray-500 text-[11px] font-medium flex flex-col md:flex-row items-center justify-between gap-4">
          <p>© 2026 Myntra Clone. Full-Stack E-Commerce Demo.</p>
          <p>
            In case of any concern, Contact Us:{' '}
            <span className="text-rose-700 font-bold">support@myntra.com</span>
          </p>
        </div>
      </div>
    </footer>
  );
};
