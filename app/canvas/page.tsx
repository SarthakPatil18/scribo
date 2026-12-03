import CanvasClient from "./canvas-client";

export const dynamic = "force-dynamic";

export default function CanvasPage() {
  const licenseKey =
    process.env.TLDRAW_LICENSE_KEY ||
    process.env.NEXT_PUBLIC_TLDRAW_LICENSE_KEY ||
    "";
  return <CanvasClient licenseKey={licenseKey} />;
}
