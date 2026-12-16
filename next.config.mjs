/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // サーバー起動時に DB の列追加チェック（src/instrumentation.ts）を実行する
    instrumentationHook: true,
  },
};

export default nextConfig;
