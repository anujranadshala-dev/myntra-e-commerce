import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { User } from '../../types';

interface AuthState {
    user: User | null;
}

const initialState: AuthState = {
    user: null,
};

const AuthSlice = createSlice({
    name: 'auth',
    initialState,
    reducers: {
        setUser: (state, action: PayloadAction<User | null>) => {
            state.user = action.payload;
        },
    
    }
})

export const { setUser } = AuthSlice.actions; // Corrected: Single export statement
export default AuthSlice.reducer;  