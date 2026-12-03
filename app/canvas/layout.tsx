import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Canvas · Scribo",
};

export default function CanvasLayout({ children }: { children: React.ReactNode }) {
  return children;
}
