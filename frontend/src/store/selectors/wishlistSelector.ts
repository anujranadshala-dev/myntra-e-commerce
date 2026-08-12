import { createSelector } from '@reduxjs/toolkit';
import { Product } from '../../types';

interface productState {
    products: Product[];
}


const products = (state: { product: productState }) => state.product.products;
const wishlistIds = (state: { wishlist: { itemIds: string[] } }) => state.wishlist.itemIds;

export const wishlistProducts = createSelector([products, wishlistIds], (products, wishlistIds) => {
    return products.filter((product) => wishlistIds.includes(product.id));
});
