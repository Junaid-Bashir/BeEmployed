/** Read-only public-source smoke check. Does not read profiles or write to the job database. */

import { BELGIAN_SOURCE_IDS } from "@shared/belgian-sources";
import { runBelgianSources } from "../extractors/belgian/src/run";

async function main() {
  for (const source of BELGIAN_SOURCE_IDS) {
    const deadline = Date.now() + 45_000;
    const result = await runBelgianSources({
      source,
      selectedSources: [source],
      selectedCountry: "belgium",
      searchTerms: ["student"],
      settings: { studentJobsOnly: "1", jobspyResultsWanted: "5" },
      shouldCancel: () => Date.now() > deadline,
    });
    process.stdout.write(
      `${JSON.stringify({ source, jobs: result.jobs.length, warnings: result.sourceErrors, sample: result.jobs.slice(0, 2).map((job) => ({ title: job.title, location: job.location, url: job.jobUrl })) })}\n`,
    );
  }
}
void main();
