import { BELGIAN_SOURCE_IDS } from "@shared/belgian-sources.js";
import type { ExtractorManifest } from "@shared/types/extractors";
import { runBelgianSources } from "./run";

export const manifest: ExtractorManifest = {
  id: "belgian",
  displayName: "Belgian portals",
  providesSources: BELGIAN_SOURCE_IDS,
  capabilities: { locationEvidence: true },
  locationCapabilities: Object.fromEntries(
    BELGIAN_SOURCE_IDS.map((source) => [
      source,
      { supportedCountryKeys: ["belgium"] },
    ]),
  ),
  run: (context) => runBelgianSources(context),
};
export default manifest;
