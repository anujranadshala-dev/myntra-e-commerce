import {createSlice, PayloadAction} from '@reduxjs/toolkit';

interface WishlistState {
    itemIds: string[];
    isWishlistOpen: boolean;

}

const initialState: WishlistState = {
    itemIds: [],
    isWishlistOpen: false,
};

const wishlistSlice = createSlice({
    name: 'wishlist',
    initialState,
    reducers: {
        setWishlist: (state, action: PayloadAction<string[]>) => {
            state.itemIds = action.payload;
        },
        toggleWishList: (state, action: PayloadAction<string>) => { // Corrected: Single definition
            const itemId = action.payload;
            const existingIndex = state.itemIds.indexOf(itemId);
            if (existingIndex !== -1) {
                // If item exists, remove it using splice for better performance with Immer
                state.itemIds.splice(existingIndex, 1);
            } else {
                // Otherwise, add it
                state.itemIds.push(itemId);
            }
        },
        setIsWishlistOpen: (state, action: PayloadAction<boolean>) => {
            state.isWishlistOpen = action.payload;
    }
    }
});

export const { toggleWishList, setWishlist, setIsWishlistOpen } = wishlistSlice.actions; // Corrected: Single export statement
export default wishlistSlice.reducer;
