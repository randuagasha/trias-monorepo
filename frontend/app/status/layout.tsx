import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Status layanan | TRIAS",
  description: "Cek kondisi layanan, lihat kabar terbaru, atau laporkan gangguan.",
};

export default function StatusLayout({ children }: LayoutProps<"/status">) {
  return children;
}
