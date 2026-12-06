import React from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react';
import type { OrderStatus } from '@/types';
import { ORDER_STATUS_LABEL } from '@/constants/orders';

/* The same form and button styles as the Profile page, so the dashboard reads as part of the app. */
export const inputClass =
  'w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-200 disabled:bg-gray-50 disabled:text-gray-600';
export const labelClass = 'block text-xs font-bold text-gray-700 mb-1';
export const primaryBtn =
  'px-4 py-2 bg-rose-600 text-white text-xs font-extrabold uppercase tracking-wider rounded-lg hover:bg-rose-700 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5';
export const secondaryBtn =
  'px-4 py-2 bg-white border border-gray-300 text-gray-800 text-xs font-extrabold uppercase tracking-wider rounded-lg hover:border-gray-400 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5';
export const cardClass = 'bg-white border border-gray-200 rounded-xl';

export const SectionHeader: React.FC<{ title: string; subtitle?: string; children?: React.ReactNode }> = ({
  title,
  subtitle,
  children,
}) => (
  <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
    <div>
      <h3 className="text-base font-extrabold text-gray-900">{title}</h3>
      {subtitle && <p className="text-xs text-gray-600">{subtitle}</p>}
    </div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </div>
);

/** Two or three mutually exclusive options, e.g. "All products / Mine". */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5"
    >
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`px-3 py-1.5 text-xs font-bold rounded-md cursor-pointer ${
            value === o.value ? 'bg-rose-50 text-rose-700' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const STATUS_STYLE: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'bg-amber-50 text-amber-800',
  PLACED: 'bg-sky-50 text-sky-800',
  PROCESSING: 'bg-indigo-50 text-indigo-800',
  SHIPPED: 'bg-violet-50 text-violet-800',
  OUT_FOR_DELIVERY: 'bg-violet-50 text-violet-800',
  DELIVERED: 'bg-emerald-50 text-emerald-800',
  CANCELLED: 'bg-gray-100 text-gray-700',
};

export const StatusBadge: React.FC<{ status: OrderStatus }> = ({ status }) => (
  <span
    className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap ${STATUS_STYLE[status]}`}
  >
    {ORDER_STATUS_LABEL[status]}
  </span>
);

/** Stock as text + icon, never colour alone. */
export const StockBadge: React.FC<{ stock: number }> = ({ stock }) =>
  stock === 0 ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-700 whitespace-nowrap">
      <AlertTriangle className="w-3 h-3" aria-hidden="true" /> Out of stock
    </span>
  ) : stock <= 5 ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-800 whitespace-nowrap">
      <AlertTriangle className="w-3 h-3" aria-hidden="true" /> Low · {stock} left
    </span>
  ) : (
    <span className="text-xs font-semibold text-gray-700 tabular-nums whitespace-nowrap">
      {stock} in stock
    </span>
  );

export const Pager: React.FC<{
  page: number;
  totalPages: number;
  total: number;
  noun: string;
  onPage: (p: number) => void;
}> = ({ page, totalPages, total, noun, onPage }) =>
  total === 0 ? null : (
    <nav aria-label={`${noun} pages`} className="flex items-center justify-between gap-3 mt-4 text-xs">
      <p className="text-gray-600">
        {total.toLocaleString('en-IN')} {noun}
        {totalPages > 1 && ` · page ${page} of ${totalPages}`}
      </p>
      {totalPages > 1 && (
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => onPage(page - 1)}
            disabled={page <= 1}
            aria-label="Previous page"
            className="p-1.5 rounded-lg border border-gray-200 hover:border-gray-400 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onPage(page + 1)}
            disabled={page >= totalPages}
            aria-label="Next page"
            className="p-1.5 rounded-lg border border-gray-200 hover:border-gray-400 disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </nav>
  );

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  text?: string;
  children?: React.ReactNode;
}> = ({ icon, title, text, children }) => (
  <div className="py-12 text-center">
    <div className="mx-auto mb-3 w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
      {icon}
    </div>
    <p className="text-sm font-bold text-gray-900">{title}</p>
    {text && <p className="text-xs text-gray-600 mt-1">{text}</p>}
    {children && <div className="mt-4">{children}</div>}
  </div>
);
