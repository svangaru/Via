import { loadInviteCard } from "@/server/share-card";
import { OG_CONTENT_TYPE, OG_SIZE, renderShareCard } from "@/server/og-card";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = "A trip invite on Via";

/** Link-preview image for /join/<token>; dead or expired links get the generic Via card. */
export default async function Image({ params }: { params: { token: string } }) {
  return renderShareCard(await loadInviteCard(params.token));
}
