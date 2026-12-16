import type { Config } from "tailwindcss";

// 色の役割を固定する:
//   brand   = アプリのメイン色（操作ボタン・選択中）
//   emerald = 受付中・回答済み（良い状態）
//   amber   = 未対応・要対応
//   violet  = 後で扱う
//   sky     = 公開予定
//   slate   = 締切・非公開・補足テキスト
//   rose    = 削除などの危険な操作
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef2ff",
          100: "#e0e7ff",
          200: "#c7d2fe",
          300: "#a5b4fc",
          400: "#818cf8",
          500: "#6366f1",
          600: "#4f46e5",
          700: "#4338ca",
          800: "#3730a3",
          900: "#312e81",
        },
      },
      fontFamily: {
        sans: [
          "Hiragino Sans",
          "Hiragino Kaku Gothic ProN",
          "BIZ UDPGothic",
          "Noto Sans JP",
          "Yu Gothic UI",
          "Meiryo",
          "system-ui",
          "sans-serif",
        ],
      },
      boxShadow: {
        card: "0 1px 2px rgba(15, 23, 42, 0.04), 0 1px 3px rgba(15, 23, 42, 0.04)",
        lift: "0 8px 24px rgba(15, 23, 42, 0.10)",
      },
      keyframes: {
        "fade-up": { "0%": { opacity: "0", transform: "translateY(6px)" }, "100%": { opacity: "1", transform: "none" } },
      },
      animation: { "fade-up": "fade-up 180ms ease-out" },
    },
  },
  plugins: [],
};

export default config;
