/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // کافه‌کتاب برداشت به‌صورت یک اپ مستقل روی همین سرور اجرا می‌شود و زیر مسیر /cafe
  // سرو می‌شود. basePath همهٔ مسیرها، لینک‌ها، تصاویر next/image و فایل‌های public
  // را خودکار زیر /cafe می‌برد تا با سایت اصلی تداخل نکند.
  basePath: '/cafe',
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
