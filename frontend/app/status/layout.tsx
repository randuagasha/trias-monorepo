import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Status layanan | TRIASE",
  description: "Cek kondisi layanan, lihat kabar terbaru, atau laporkan gangguan.",
};

export default function StatusLayout({ children }: LayoutProps<"/status">) {
  return children;
}
