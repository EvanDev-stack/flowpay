import { createFileRoute } from "@tanstack/react-router";
import { FeaturesPage } from "@/features/public/pages";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/features")({
  head: () =>
    pageMeta(
      "Produk dan fitur",
      "Pelajari orkestrasi pembayaran, ledger, settlement, dan pengiriman webhook NusaPay.",
    ),
  component: FeaturesPage,
});
