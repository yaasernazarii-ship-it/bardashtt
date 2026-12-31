'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Nav from './Nav';
import Footer from './Footer';
import SupportChat from './SupportChat';
import SupportFab from './SupportFab';
import PlayFab from './PlayFab';
import CafeFab from './CafeFab';
import MobileBottomNav from './MobileBottomNav';

export default function ClientChrome({ children, logo, nav, footer }) {
  const [chatOpen, setChatOpen] = useState(false);
  const pathname = usePathname();
  // صفحهٔ برداشت سینمای پارس یک سایت مستقل است و نباید دکمه‌های کافهٔ کتاب و
  // پشتیبانیِ خانوادهٔ برداشت را نشان بدهد؛ فقط همین صفحه استثناست.
  const standalone = pathname === '/cinema-pars';

  useEffect(() => {
    const open = () => setChatOpen(true);
    window.addEventListener('bardasht:open-chat', open);
    return () => window.removeEventListener('bardasht:open-chat', open);
  }, []);

  return (
    <>
      <Nav onOpenChat={() => setChatOpen(true)} logo={logo} content={nav} hideSupport={standalone} />
      <main>{children}</main>
      <Footer content={footer} />
      <MobileBottomNav />
      {/* کافه، بازی و پشتیبانی در یک ستون واحد: بازی بالای دکمهٔ پشتیبانی */}
      {standalone ? null : (
        <>
          <div className="fab-stack">
            <CafeFab label={nav.cafeLabel} href={nav.cafeHref} />
            <PlayFab label={nav.playLabel} hint={nav.playHint} />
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
      )}
    </>
  );
}
