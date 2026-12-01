import { useGetProductsQuery, toProductQueryParams } from '@/api/productsApi';
import { useAppSelector } from '@/store/hooks';

/**
 * The catalogue query for the current filters and page. The grid and the filter sidebar both call this hook.
 * RTK Query de-duplicates identical requests, so it hits the network once.
 */
export function useProductListing() {
  const filters = useAppSelector(state => state.filter.filters);
  const page = useAppSelector(state => state.filter.page);
  return useGetProductsQuery(toProductQueryParams(filters, page));
}
