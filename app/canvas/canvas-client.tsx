"use client";

import dynamic from "next/dynamic";

const CanvasBoard = dynamic(() => import("@/components/CanvasBoard"), {
  ssr: false,
  loading: () => (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
      }}
    >
      Opening the canvas…
    </div>
  ),
});

export default function CanvasClient({ licenseKey }: { licenseKey: string }) {
  return <CanvasBoard licenseKey={licenseKey} />;
}
