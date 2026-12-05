// نام قبلیِ این ماژول حفظ شده تا مسیر و تایمر موجود (announce-news) بدون تغییر
// کار کند؛ منطق واقعی در lib/newsAnnouncer.js و برای همهٔ کانال‌هاست.
export { announcePendingNews, activeChannels } from '@/lib/newsAnnouncer';
