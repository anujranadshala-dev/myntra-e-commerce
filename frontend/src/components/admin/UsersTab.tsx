import React, { useEffect, useState } from 'react';
import { Ban, Loader2, Search, ShieldCheck, Store, User as UserIcon, Users, X } from 'lucide-react';
import type { AdminUser, Role } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { Avatar } from '@/components/ui/Avatar';
import { useGetAdminUserQuery, useGetAdminUsersQuery, useUpdateAdminUserMutation } from '@/api/adminApi';
import { getApiError } from '@/api/baseApi';
import { formatDate, formatPrice, formatShortDateTime } from '@/utils/format';
import {
  EmptyState,
  Pager,
  SectionHeader,
  Segmented,
  StatusBadge,
  cardClass,
  inputClass,
  primaryBtn,
  secondaryBtn,
} from './dashboardUi';

type RoleFilter = 'all' | Role | 'blocked';

const ROLE_LABEL: Record<Role, string> = { user: 'Shopper', seller: 'Seller', admin: 'Admin' };
const ROLE_STYLE: Record<Role, string> = {
  user: 'bg-gray-100 text-gray-700',
  seller: 'bg-rose-50 text-rose-700',
  admin: 'bg-violet-50 text-violet-800',
};

const RoleBadge: React.FC<{ role: Role }> = ({ role }) => (
  <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${ROLE_STYLE[role]}`}>
    {ROLE_LABEL[role]}
  </span>
);

const BlockedBadge = () => (
  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-gray-800 text-white">
    <Ban className="w-3 h-3" aria-hidden="true" /> Blocked
  </span>
);

/** Admin: every account. Search, filter by role, open one to change role or block it. */
export const UsersTab: React.FC<{ currentUserId: string }> = ({ currentUserId }) => {
  const [filter, setFilter] = useState<RoleFilter>('all');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isFetching, isError, error } = useGetAdminUsersQuery({
    page,
    q: q || undefined,
    role: filter === 'all' || filter === 'blocked' ? undefined : filter,
    blocked: filter === 'blocked' ? true : undefined,
  });
  const users = data?.items ?? [];

  return (
    <section aria-label="Users">
      <SectionHeader
        title="Users"
        subtitle="Every account in the store. Open one to see their orders, make them a seller, or block them."
      />

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name or email"
            aria-label="Search users"
            className={`${inputClass} pl-9`}
          />
        </div>
        <Segmented
          label="Account type"
          value={filter}
          onChange={v => {
            setFilter(v);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All' },
            { value: 'user', label: 'Shoppers' },
            { value: 'seller', label: 'Sellers' },
            { value: 'admin', label: 'Admins' },
            { value: 'blocked', label: 'Blocked' },
          ]}
        />
      </div>

      <div className={`${cardClass} overflow-hidden`}>
        {isLoading ? (
          <p className="p-6 text-sm text-gray-600 flex items-center gap-2" role="status">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading users…
          </p>
        ) : isError ? (
          <p role="alert" className="p-6 text-sm text-rose-700">
            {getApiError(error).message}
          </p>
        ) : users.length === 0 ? (
          <EmptyState
            icon={<Users className="w-5 h-5" aria-hidden="true" />}
            title={q ? `No accounts match "${q}"` : 'No accounts here'}
          />
        ) : (
          <div className={`overflow-x-auto transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-[11px] uppercase tracking-wider text-gray-600">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-bold">
                    Account
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-bold">
                    Type
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-bold text-right">
                    Orders
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-bold text-right">
                    Spent
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-bold text-right">
                    Products
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-bold">
                    Joined
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {users.map(u => (
                  <UserRow
                    key={u.id}
                    user={u}
                    isYou={u.id === currentUserId}
                    onOpen={() => setOpenId(u.id)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data && (
        <Pager
          page={data.meta.page}
          totalPages={data.meta.totalPages}
          total={data.meta.total}
          noun="accounts"
          onPage={setPage}
        />
      )}

      {openId && (
        <UserDetail userId={openId} isYou={openId === currentUserId} onClose={() => setOpenId(null)} />
      )}
    </section>
  );
};

const UserRow: React.FC<{ user: AdminUser; isYou: boolean; onOpen: () => void }> = ({
  user,
  isYou,
  onOpen,
}) => (
  <tr className="hover:bg-gray-50/60">
    <td className="px-4 py-3">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open account ${user.name}`}
        className="flex items-center gap-3 text-left min-w-[220px] cursor-pointer group"
      >
        <Avatar name={user.name} src={user.avatarUrl} size={32} />
        <span className="min-w-0">
          <span className="block font-semibold text-gray-900 group-hover:text-rose-700 truncate">
            {user.name}
            {isYou && <span className="ml-1.5 text-[11px] font-bold text-gray-500">(you)</span>}
          </span>
          <span className="block text-xs text-gray-600 truncate max-w-[260px]">{user.email}</span>
        </span>
      </button>
    </td>
    <td className="px-4 py-3">
      <div className="flex flex-wrap gap-1">
        <RoleBadge role={user.role} />
        {user.isBlocked && <BlockedBadge />}
      </div>
    </td>
    <td className="px-4 py-3 text-right tabular-nums">{user.stats.orders}</td>
    <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">{formatPrice(user.stats.spent)}</td>
    <td className="px-4 py-3 text-right tabular-nums">{user.role === 'user' ? '—' : user.stats.products}</td>
    <td className="px-4 py-3 text-xs text-gray-700 whitespace-nowrap">{formatDate(user.createdAt)}</td>
  </tr>
);

// ---------------------------------------------------------------------------------------------

const UserDetail: React.FC<{ userId: string; isYou: boolean; onClose: () => void }> = ({
  userId,
  isYou,
  onClose,
}) => {
  const { data: user, isLoading, isError, error } = useGetAdminUserQuery(userId);
  const [update, updateState] = useUpdateAdminUserMutation();
  const [actionError, setActionError] = useState<string | null>(null);

  const run = async (change: { role?: 'user' | 'seller'; isBlocked?: boolean }, question?: string) => {
    if (question && !confirm(question)) return;
    setActionError(null);
    try {
      await update({ id: userId, ...change }).unwrap();
    } catch (err) {
      setActionError(getApiError(err).message);
    }
  };

  const locked = isYou || user?.role === 'admin';

  return (
    <Modal
      onClose={onClose}
      title="Account details"
      maxWidth="max-w-2xl"
      className="max-h-[90vh] flex flex-col"
    >
      <div className="p-4 sm:px-6 border-b border-gray-100 flex items-start justify-between gap-3">
        {user ? (
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={user.name} src={user.avatarUrl} size={44} />
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-gray-900 flex flex-wrap items-center gap-2">
                {user.name}
                <RoleBadge role={user.role} />
                {user.isBlocked && <BlockedBadge />}
              </h3>
              <p className="text-xs text-gray-600 break-all">
                {user.email}
                {user.mobile && ` · +91 ${user.mobile}`}
              </p>
            </div>
          </div>
        ) : (
          <h3 className="text-base font-extrabold text-gray-900">Account</h3>
        )}
        <button
          onClick={onClose}
          aria-label="Close account details"
          className="p-1 text-gray-500 hover:text-gray-800 rounded-lg cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-gray-50/50 space-y-4">
        {isLoading ? (
          <p className="text-sm text-gray-600 flex items-center gap-2" role="status">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading account…
          </p>
        ) : isError || !user ? (
          <p role="alert" className="text-sm text-rose-700">
            {getApiError(error).message}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <MiniStat label="Orders" value={String(user.stats.orders)} />
              <MiniStat label="Spent" value={formatPrice(user.stats.spent)} />
              <MiniStat
                label="Live products"
                value={user.role === 'user' ? '—' : String(user.stats.products)}
              />
              <MiniStat label="Joined" value={formatDate(user.createdAt)} />
            </div>
            <p className="text-xs text-gray-600">
              Last login: {user.lastLoginAt ? formatShortDateTime(user.lastLoginAt) : 'never'}
              {user.googleLinked && ' · Signs in with Google'}
              {user.isBlocked && user.blockedAt && ` · Blocked ${formatShortDateTime(user.blockedAt)}`}
            </p>

            {/* Actions */}
            <div className={`${cardClass} p-4`}>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-600 mb-2">
                Manage account
              </h4>
              {locked ? (
                <p className="text-sm text-gray-700 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-gray-500" aria-hidden="true" />
                  {isYou
                    ? "This is your own account: it can't be changed here."
                    : "Admin accounts can't be changed here."}
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {user.role === 'user' ? (
                      <button
                        type="button"
                        disabled={updateState.isLoading}
                        onClick={() =>
                          run(
                            { role: 'seller' },
                            `Make ${user.name} a seller? They'll be able to list products.`,
                          )
                        }
                        className={primaryBtn}
                      >
                        <Store className="w-4 h-4" aria-hidden="true" /> Make seller
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={updateState.isLoading}
                        onClick={() => run({ role: 'user' }, `Turn ${user.name} back into a shopper?`)}
                        className={secondaryBtn}
                      >
                        <UserIcon className="w-4 h-4" aria-hidden="true" /> Make shopper
                      </button>
                    )}
                    {user.isBlocked ? (
                      <button
                        type="button"
                        disabled={updateState.isLoading}
                        onClick={() => run({ isBlocked: false })}
                        className={secondaryBtn}
                      >
                        Unblock
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={updateState.isLoading}
                        onClick={() =>
                          run(
                            { isBlocked: true },
                            `Block ${user.name}? They're signed out everywhere and can't log in until unblocked.`,
                          )
                        }
                        className="px-4 py-2 bg-white border border-gray-300 text-rose-700 text-xs font-extrabold uppercase tracking-wider rounded-lg hover:border-rose-400 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <Ban className="w-4 h-4" aria-hidden="true" /> Block
                      </button>
                    )}
                    {updateState.isLoading && (
                      <Loader2
                        className="w-4 h-4 animate-spin text-gray-500 self-center"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  {user.role === 'seller' && (
                    <p className="mt-2 text-[11px] text-gray-600">
                      A seller with live products can't become a shopper: remove their products first.
                      Blocking a seller doesn't hide their products.
                    </p>
                  )}
                  {actionError && (
                    <p role="alert" className="mt-2 text-xs font-bold text-rose-700">
                      {actionError}
                    </p>
                  )}
                </>
              )}
            </div>

            <div className={`${cardClass} p-4`}>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-600 mb-2">
                Latest orders
              </h4>
              {user.recentOrders.length === 0 ? (
                <p className="text-xs text-gray-600">No orders yet.</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {user.recentOrders.map(o => (
                    <li key={o.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-gray-900 truncate">{o.orderNumber}</p>
                        <p className="text-gray-500">
                          {formatShortDateTime(o.createdAt)} · {o.units} {o.units === 1 ? 'item' : 'items'}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <StatusBadge status={o.status} />
                        <span className="font-bold tabular-nums w-20 text-right">
                          {formatPrice(o.totalAmount)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};

const MiniStat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className={`${cardClass} p-3`}>
    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-600">{label}</p>
    <p className="text-sm font-extrabold text-gray-900 tabular-nums mt-0.5 truncate">{value}</p>
  </div>
);
