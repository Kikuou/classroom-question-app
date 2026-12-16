"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** URL の QR コードを SVG で表示（投影モード用） */
export function QrCode({ url, size = 220 }: { url: string; size?: number }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    if (!url) return;
    QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0f172a", light: "#ffffff" } })
      .then(setSvg)
      .catch(() => setSvg(""));
  }, [url]);
  return (
    <div
      style={{ width: size, height: size }}
      className="overflow-hidden rounded-xl bg-white [&>svg]:h-full [&>svg]:w-full"
      aria-label="参加用QRコード"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
