'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

// دستیار هوشمند و چت پشتیبانی روی همهٔ صفحه‌های پنل سوار می‌شوند ولی بخش اصلی کار
// نیستند. اگر مستقیم import شوند، کدشان داخل باندل مشترک داشبورد می‌نشیند و هر
// صفحهٔ پنل باید آن را دانلود و اجرا کند. اینجا با dynamic و ssr:false جدا می‌شوند
// و بعد از اولین رنگ‌آمیزی (idle) بارگذاری می‌شوند، پس باز شدن صفحه کند نمی‌شود.
const BardashtAI = dynamic(() => import('./BardashtAI'), { ssr: false });
const SupportChat = dynamic(() => import('./SupportChat'), { ssr: false });

export default function DashboardOverlays({ showAssistant }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const w = window;
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(() => setReady(true), { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = setTimeout(() => setReady(true), 1200);
    return () => clearTimeout(t);
  }, []);

  if (!ready) return null;
  return (
    <>
      {showAssistant ? <BardashtAI /> : null}
      <SupportChat />
    </>
  );
}
