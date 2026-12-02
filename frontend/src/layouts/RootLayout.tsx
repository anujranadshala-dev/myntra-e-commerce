import React from 'react';
import { Outlet } from 'react-router';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { CartDrawer } from '@/components/cart/CartDrawer';
import { AuthModal } from '@/components/auth/AuthModal';
import { ChatLauncher } from '@/components/assistant/ChatLauncher';
import { useAppSelector } from '@/store/hooks';
import { useSessionRestore } from '@/hooks/useSessionRestore';

/** App shell: global chrome plus overlays that can open from any page (cart drawer, login). */
export const RootLayout: React.FC = () => {
  useSessionRestore();
  const isAuthOpen = useAppSelector(state => state.auth.isAuthOpen);
  const isCartOpen = useAppSelector(state => state.ui.isCartOpen);

  return (
    <div className="min-h-screen bg-gray-50/50 flex flex-col font-sans antialiased text-gray-900">
      <Navbar />
      <Outlet />
      <Footer />
      <ChatLauncher />
      {isCartOpen && <CartDrawer />}
      {isAuthOpen && <AuthModal />}
    </div>
  );
};
