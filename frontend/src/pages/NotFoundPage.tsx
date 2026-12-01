import React from 'react';
import { Link } from 'react-router';
import { PackageX } from 'lucide-react';

export const NotFoundPage: React.FC = () => (
  <main className="flex-1 flex items-center justify-center px-4 py-24">
    <div className="text-center space-y-4">
      <div className="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center text-rose-500 mx-auto">
        <PackageX className="w-8 h-8" aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-black text-gray-900">Page not found</h1>
      <p className="text-sm text-gray-500">The page you're looking for doesn't exist or has moved.</p>
      <Link
        to="/"
        className="inline-block bg-rose-600 text-white font-bold text-xs uppercase tracking-wider px-6 py-2.5 rounded-lg shadow-md hover:bg-rose-700"
      >
        Continue Shopping
      </Link>
    </div>
  </main>
);
