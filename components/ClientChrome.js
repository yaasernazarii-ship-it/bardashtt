'use client';

import { useState, useEffect } from 'react';
import Nav from './Nav';
import Footer from './Footer';
import SupportChat from './SupportChat';
import SupportFab from './SupportFab';
import CafeFab from './CafeFab';
import MobileBottomNav from './MobileBottomNav';

export default function ClientChrome({ children, logo, nav, footer }) {
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    const open = () => setChatOpen(true);
    window.addEventListener('bardasht:open-chat', open);
    return () => window.removeEventListener('bardasht:open-chat', open);
  }, []);

  return (
    <>
      <Nav onOpenChat={() => setChatOpen(true)} logo={logo} content={nav} />
      <main>{children}</main>
      <Footer content={footer} />
      <MobileBottomNav />
      {/* کافه و پشتیبانی در یک ستون واحد: کافه بالا، پشتیبانی دقیقاً زیرش */}
      <div className="fab-stack">
        <CafeFab label={nav.cafeLabel} href={nav.cafeHref} />
        <SupportFab onOpenChat={() => setChatOpen(true)} labels={{
          button: nav.supportButton,
          faq: nav.supportFaq,
          chat: nav.supportChat,
          chatHint: nav.supportChatHint,
          call: nav.callLabel,
          phoneText: nav.phoneText,
        }} />
      </div>
      <SupportChat isOpen={chatOpen} onClose={() => setChatOpen(false)} />
    </>
  );
}
