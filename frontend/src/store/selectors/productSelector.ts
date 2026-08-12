import { createSelector } from '@reduxjs/toolkit';
import { Product } from '../../types';

interface productState {
    products: Product[];
}


const products = (state: { product: productState }) => state.product.products;

export const availableBrands = createSelector([products], (products) => {
    return [...new Set(products.map((product) => product.brand))];
});
