import React, { useState } from 'react';
import { Link } from 'react-router';
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Loader2, Minus, RefreshCw } from 'lucide-react';
import { useGetAnalyticsOverviewQuery } from '@/api/analyticsApi';
import { getApiError } from '@/api/baseApi';
import { ORDER_STATUS_LABEL } from '@/constants/orders';
import { formatPrice } from '@/utils/format';

/*
 * Chart tokens. One series per chart, so one hue (validated: lightness band, chroma, 3:1 contrast on white).
 * Text always uses text inks, never the series colour.
 */
const SERIES = '#257de0';
const GRID = '#eaeaec';
const AXIS_TEXT = '#696b79';
const TEXT = '#282c3f';

const RANGES = [7, 30, 90] as const;

const compactInr = (n: number) =>
  n >= 1e7
    ? `₹${(n / 1e7).toFixed(1)}Cr`
    : n >= 1e5
      ? `₹${(n / 1e5).toFixed(1)}L`
      : n >= 1e3
        ? `₹${Math.round(n / 1e3)}K`
        : `₹${n}`;
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

interface AnalyticsDashboardProps {
  scope: 'store' | 'seller';
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({ scope }) => {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const { data, isLoading, isFetching, isError, error, refetch } = useGetAnalyticsOverviewQuery({
    scope,
    days,
  });

  return (
    <section className="space-y-6" aria-label={scope === 'store' ? 'Store analytics' : 'My sales analytics'}>
      {/* Filters: one row, above every chart */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-extrabold uppercase text-gray-900">
            {scope === 'store' ? 'Store performance' : 'My sales'}
          </h3>
          {data && (
            <p className="text-[11px] text-gray-500">
              {new Date(data.range.from).toLocaleDateString('en-IN')} –{' '}
              {new Date(data.range.to).toLocaleDateString('en-IN')} · IST
            </p>
          )}
        </div>
        <div
          role="radiogroup"
          aria-label="Date range"
          className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5"
        >
          {RANGES.map(r => (
            <button
              key={r}
              role="radio"
              aria-checked={days === r}
              onClick={() => setDays(r)}
              className={`px-3 py-1.5 text-xs font-bold rounded-md cursor-pointer ${days === r ? 'bg-gray-900 text-white' : 'text-gray-600 hover:text-gray-900'}`}
            >
              Last {r} days
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="py-20 flex justify-center" role="status">
          <Loader2 className="w-6 h-6 animate-spin text-gray-500" aria-label="Loading analytics" />
        </div>
      ) : isError || !data ? (
        <div role="alert" className="py-12 text-center space-y-3">
          <p className="text-sm font-bold text-gray-900">Couldn't load analytics</p>
          <p className="text-xs text-gray-500">{getApiError(error).message}</p>
          <button
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Retry
          </button>
        </div>
      ) : (
        <div className={`space-y-6 transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
          {/* Headline numbers are stat tiles, not charts */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiTile
              label="GMV"
              hint="Value of non-cancelled orders"
              value={formatPrice(data.kpis.gmv)}
              current={data.kpis.gmv}
              previous={data.previousKpis.gmv}
            />
            <KpiTile
              label="Revenue collected"
              hint="Payments received"
              value={formatPrice(data.kpis.revenue)}
              current={data.kpis.revenue}
              previous={data.previousKpis.revenue}
            />
            <KpiTile
              label="Orders"
              value={data.kpis.orders.toLocaleString('en-IN')}
              current={data.kpis.orders}
              previous={data.previousKpis.orders}
            />
            <KpiTile
              label="Avg. order value"
              value={formatPrice(data.kpis.avgOrderValue)}
              current={data.kpis.avgOrderValue}
              previous={data.previousKpis.avgOrderValue}
            />
            <KpiTile
              label="Units sold"
              value={data.kpis.unitsSold.toLocaleString('en-IN')}
              current={data.kpis.unitsSold}
              previous={data.previousKpis.unitsSold}
            />
            <KpiTile
              label="Cancellation rate"
              value={`${data.kpis.cancellationRate}%`}
              current={data.kpis.cancellationRate}
              previous={data.previousKpis.cancellationRate}
              lowerIsBetter
            />
            {data.kpis.newCustomers !== null && (
              <KpiTile label="New customers" value={data.kpis.newCustomers.toLocaleString('en-IN')} />
            )}
            <PaymentSplit methods={data.paymentMethods} />
          </div>

          <ChartCard title="GMV per day" subtitle="Non-cancelled orders, by order date (IST)">
            <SalesChart data={data.salesByDay} />
            <details className="mt-3">
              <summary className="text-[11px] font-bold text-gray-500 cursor-pointer">View as table</summary>
              <div className="max-h-56 overflow-y-auto mt-2">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-gray-500">
                      <th className="py-1 font-bold">Date</th>
                      <th className="py-1 font-bold text-right">GMV</th>
                      <th className="py-1 font-bold text-right">Orders</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.salesByDay.map(d => (
                      <tr key={d.date} className="border-t border-gray-100">
                        <td className="py-1">{shortDate(d.date)}</td>
                        <td className="py-1 text-right tabular-nums">{formatPrice(d.gmv)}</td>
                        <td className="py-1 text-right tabular-nums">{d.orders}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </ChartCard>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="Orders by status" subtitle="All orders in the period">
              <HorizontalBars
                data={data.ordersByStatus.map(s => ({
                  label: ORDER_STATUS_LABEL[s.status] ?? s.status,
                  value: s.count,
                }))}
                format={v => v.toLocaleString('en-IN')}
                valueName="Orders"
              />
            </ChartCard>
            <ChartCard title="Top brands by sales" subtitle="Line-item sales, non-cancelled">
              <HorizontalBars
                data={data.topBrands.map(b => ({ label: b.brand, value: b.revenue }))}
                format={compactInr}
                tooltipFormat={formatPrice}
                valueName="Sales"
              />
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="Best sellers" subtitle="By units sold">
              {data.topProducts.length === 0 ? (
                <EmptyNote />
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-gray-500">
                      <th className="pb-2 font-bold">Product</th>
                      <th className="pb-2 font-bold text-right">Units</th>
                      <th className="pb-2 font-bold text-right">Sales</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topProducts.slice(0, 6).map(p => (
                      <tr key={p.productId} className="border-t border-gray-100">
                        <td className="py-2 pr-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {p.image && (
                              <img
                                src={p.image}
                                alt=""
                                loading="lazy"
                                className="w-8 h-10 object-cover object-top rounded bg-gray-100 shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="font-extrabold uppercase text-[10px] text-gray-500">{p.brand}</p>
                              {p.slug ? (
                                <Link
                                  to={`/product/${p.slug}`}
                                  className="block truncate font-semibold text-gray-900 hover:text-rose-700"
                                >
                                  {p.title}
                                </Link>
                              ) : (
                                <p className="truncate font-semibold text-gray-900">{p.title}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-2 text-right tabular-nums font-bold">{p.unitsSold}</td>
                        <td className="py-2 text-right tabular-nums">{formatPrice(p.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </ChartCard>

            <ChartCard title="Low stock" subtitle="Active products with 5 or fewer units">
              {data.lowStock.length === 0 ? (
                <EmptyNote text="All products are well stocked." />
              ) : (
                <ul className="divide-y divide-gray-100 text-xs">
                  {data.lowStock.map(p => (
                    <li key={p.id} className="py-2 flex items-center justify-between gap-3">
                      <Link
                        to={`/product/${p.slug}`}
                        className="min-w-0 truncate font-semibold text-gray-900 hover:text-rose-700"
                      >
                        <span className="font-extrabold uppercase text-[10px] text-gray-500 mr-1.5">
                          {p.brand}
                        </span>
                        {p.title}
                      </Link>
                      {/* Status = icon + label, never colour alone */}
                      <span
                        className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold ${
                          p.stock === 0 ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                        {p.stock === 0 ? 'Out of stock' : `${p.stock} left`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </ChartCard>
          </div>
        </div>
      )}
    </section>
  );
};

// ---------------------------------------------------------------------------------------------

const ChartCard: React.FC<{ title: string; subtitle?: string; children: React.ReactNode }> = ({
  title,
  subtitle,
  children,
}) => (
  <div className="bg-white border border-gray-100 rounded-xl p-4">
    <h4 className="text-xs font-extrabold text-gray-900">{title}</h4>
    {subtitle && <p className="text-[11px] text-gray-500 mb-3">{subtitle}</p>}
    {children}
  </div>
);

const EmptyNote: React.FC<{ text?: string }> = ({ text = 'No sales in this period yet.' }) => (
  <p className="text-xs text-gray-500 py-6 text-center">{text}</p>
);

interface KpiTileProps {
  label: string;
  value: string;
  hint?: string;
  current?: number;
  previous?: number;
  /** For metrics like cancellation rate, a decrease is good news. */
  lowerIsBetter?: boolean;
}

const KpiTile: React.FC<KpiTileProps> = ({
  label,
  value,
  hint,
  current,
  previous,
  lowerIsBetter = false,
}) => {
  let delta: React.ReactNode = null;
  if (current !== undefined && previous !== undefined) {
    if (previous === 0) {
      delta = <span className="text-gray-500">no prior data</span>;
    } else {
      const pct = ((current - previous) / previous) * 100;
      const flat = Math.abs(pct) < 0.5;
      const good = flat ? null : pct > 0 !== lowerIsBetter;
      const Icon = flat ? Minus : pct > 0 ? ArrowUpRight : ArrowDownRight;
      delta = (
        <span
          className={`inline-flex items-center gap-0.5 font-bold ${good === null ? 'text-gray-500' : good ? 'text-emerald-700' : 'text-rose-700'}`}
        >
          <Icon className="w-3.5 h-3.5" aria-hidden="true" />
          {flat ? 'flat' : `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`}
          <span className="font-medium text-gray-500 ml-1">vs prev.</span>
        </span>
      );
    }
  }
  return (
    <div className="bg-white border border-gray-100 rounded-xl p-4" title={hint}>
      <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500">{label}</p>
      <p className="text-xl font-black text-gray-900 mt-1 tabular-nums">{value}</p>
      {delta && <p className="text-[11px] mt-1">{delta}</p>}
    </div>
  );
};

const PaymentSplit: React.FC<{ methods: { method: string; orders: number }[] }> = ({ methods }) => {
  const total = methods.reduce((s, m) => s + m.orders, 0);
  return (
    <div className="bg-white border border-gray-100 rounded-xl p-4">
      <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500">Payment mix</p>
      <ul className="mt-1.5 space-y-0.5 text-xs">
        {methods.map(m => (
          <li key={m.method} className="flex justify-between gap-2">
            <span className="text-gray-600">{m.method === 'COD' ? 'Cash on delivery' : 'Online'}</span>
            <span className="font-bold text-gray-900 tabular-nums">
              {total ? Math.round((m.orders / total) * 100) : 0}%
            </span>
          </li>
        ))}
        {methods.length === 0 && <li className="text-gray-500">–</li>}
      </ul>
    </div>
  );
};

// ---------------------------------------------------------------------------------------------

const SalesTooltip: React.FC<TooltipContentProps> = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload as { date: string; gmv: number; orders: number };
  return (
    <div className="bg-white border border-gray-200 shadow-lg rounded-lg px-3 py-2 text-xs">
      <p className="font-bold text-gray-900">{shortDate(row.date)}</p>
      <p className="text-gray-600 flex items-center gap-1.5">
        <span className="inline-block w-2.5 h-0.5" style={{ background: SERIES }} aria-hidden="true" />
        GMV <span className="font-bold text-gray-900 tabular-nums">{formatPrice(row.gmv)}</span>
      </p>
      <p className="text-gray-600">
        Orders <span className="font-bold text-gray-900 tabular-nums">{row.orders}</span>
      </p>
    </div>
  );
};

const SalesChart: React.FC<{ data: { date: string; gmv: number; orders: number }[] }> = ({ data }) => (
  <div className="h-56" role="img" aria-label={`GMV per day over ${data.length} days`}>
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis
          dataKey="date"
          tickFormatter={shortDate}
          tick={{ fill: AXIS_TEXT, fontSize: 11 }}
          tickLine={false}
          axisLine={{ stroke: GRID }}
          minTickGap={24}
        />
        <YAxis
          tickFormatter={compactInr}
          tick={{ fill: AXIS_TEXT, fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          width={52}
        />
        <Tooltip
          content={props => <SalesTooltip {...props} />}
          cursor={{ stroke: AXIS_TEXT, strokeDasharray: '3 3' }}
        />
        <Line
          type="monotone"
          dataKey="gmv"
          stroke={SERIES}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4, fill: SERIES, stroke: '#fff', strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  </div>
);

interface BarsProps {
  data: { label: string; value: number }[];
  format: (v: number) => string;
  tooltipFormat?: (v: number) => string;
  valueName: string;
}

/** Horizontal bars for ranked categories: long labels stay readable and values are labelled at the bar end. */
const HorizontalBars: React.FC<BarsProps> = ({ data, format, tooltipFormat = format, valueName }) => {
  if (data.length === 0) return <EmptyNote />;
  return (
    <div
      style={{ height: Math.max(120, data.length * 30 + 16) }}
      role="img"
      aria-label={`${valueName} by category`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 56, bottom: 0, left: 0 }}
          barCategoryGap={8}
        >
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="label"
            width={110}
            tick={{ fill: TEXT, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: '#f5f5f6' }}
            formatter={v => [tooltipFormat(Number(v)), valueName]}
            contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#e5e7eb' }}
          />
          <Bar dataKey="value" fill={SERIES} radius={[0, 4, 4, 0]} maxBarSize={16} isAnimationActive={false}>
            <LabelList
              dataKey="value"
              position="right"
              formatter={v => format(Number(v))}
              style={{ fill: TEXT, fontSize: 11, fontWeight: 700 }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
