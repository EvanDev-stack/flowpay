import { createFileRoute } from "@tanstack/react-router";
import { PricingPage } from "@/features/public/pages";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/pricing")({
  head: () =>
    pageMeta(
      "Harga",
      "Informasi harga NusaPay menunggu konfirmasi biaya dan tarif yang disepakati backend.",
    ),
  component: PricingPage,
});
