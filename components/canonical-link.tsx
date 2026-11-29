import NextLink from "next/link";
import type { ComponentProps } from "react";
import { canonicalGuidePath } from "@/lib/seo-routes";

/**
 * Render one-hop navigation to the public canonical guide URL.
 * This is an adapter around NextLink, not a new navigation client.
 *
 * Keep directory hubs, utility paths, fragments, query strings and external
 * destinations unchanged; only the retired single-slug article URLs move.
 */
export default function Link({ href, ...props }: ComponentProps<typeof NextLink>) {
  const destination = typeof href === "string"
    ? canonicalGuidePath(href)
    : href.pathname
      ? { ...href, pathname: canonicalGuidePath(href.pathname) }
      : href;
  // Guide-heavy directories contain dozens of links. Viewport prefetching
  // each one spends Worker requests and SSR CPU even when nobody opens it.
  // Keep explicit callers' prefetch choices and normal click navigation.
  const pathname = typeof destination === "string" ? destination : destination.pathname;
  const guidePrefetch = pathname?.startsWith("/guides/") ? false : undefined;
  return <NextLink {...props} href={destination} prefetch={props.prefetch ?? guidePrefetch} />;
}
