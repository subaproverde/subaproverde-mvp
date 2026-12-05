import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Simulator from "./simulator";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Piloto do WhatsApp | Suba Pro Verde",
  robots: { index: false, follow: false },
};

export default function ObserverPreview() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return <Simulator />;
}
