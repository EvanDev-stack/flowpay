import { createFileRoute } from "@tanstack/react-router";
import { ContactPage } from "@/features/public/pages";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/contact")({
  head: () =>
    pageMeta("Kontak", "Hubungi tim NusaPay untuk membahas kebutuhan integrasi pembayaran."),
  component: ContactPage,
});
