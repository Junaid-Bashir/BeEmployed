import {
  createLocationIntent,
  getSourceLocationPlan,
} from "@shared/location-domain";
import type { ExtractorRuntimeContext } from "@shared/types/extractors";
import { describe, expect, it, vi } from "vitest";
import { manifest } from "../src/manifest";
import {
  nextListingUrl,
  parsePortal,
  parseStudentBe,
  portalSearchUrls,
  runBelgianSources,
  vacancyUrl,
} from "../src/run";

const context = (
  patch: Partial<ExtractorRuntimeContext> = {},
): ExtractorRuntimeContext => ({
  source: "studentbe",
  selectedSources: ["studentbe"],
  selectedCountry: "belgium",
  settings: { studentJobsOnly: "1", jobspyResultsWanted: "1" },
  searchTerms: ["student"],
  ...patch,
});
const student = {
  active: true,
  title: "Customer care",
  url: "company-customer-care/",
  company: { name: "Fixture employer" },
  city: "Leuven",
  latitude: 50.88,
  longitude: 4.7,
  type: "student_job",
};
const vdab =
  '<div class="product-tile"><a href="https://www.vdab.be/vindeenjob/vacatures/123/student-in-leuven?tracking=example"><h2 class="product-title">Student winkelmedewerker</h2><div class="location-job"><strong>Fixture shop</strong> voor een job in <strong>LEUVEN</strong></div><div class="job-tags">Studentenjob</div></a></div>';

describe("Belgian public portals", () => {
  it("continues past out-of-city cards instead of letting them fill the result budget", async () => {
    const fetchImpl = vi.fn().mockImplementation(async (url: string) => {
      if (!url.includes("/api/")) return new Response("");
      const page = Number(new URL(url).searchParams.get("page"));
      return new Response(
        JSON.stringify({
          res: [
            {
              ...student,
              city: page === 1 ? "Brussels" : "Leuven",
              url: `local-${page}/`,
            },
          ],
        }),
      );
    });
    const result = await runBelgianSources(
      context({
        locationIntent: createLocationIntent({
          selectedCountry: "belgium",
          cityLocations: ["Leuven"],
        }),
      }),
      fetchImpl,
    );
    expect(result.jobs).toHaveLength(1);
    expect(result.jobs[0].location).toBe("Leuven");
    expect(fetchImpl.mock.calls.some(([url]) => url.includes("page=2"))).toBe(
      true,
    );
  });
  it("queries every requested general role without a hidden student search", async () => {
    expect(
      portalSearchUrls("vdab", ["Python Developer", "Data Engineer"], false),
    ).toEqual([
      "https://www.vdab.be/vindeenjob/jobs/python-developer",
      "https://www.vdab.be/vindeenjob/jobs/data-engineer",
    ]);
    const fetchImpl = vi.fn().mockImplementation(async (url: string) => {
      if (!url.includes("/jobs/")) return new Response("");
      const python = url.endsWith("python-developer");
      return new Response(
        `<article><a href="https://www.vdab.be/vindeenjob/vacatures/${python ? 123 : 456}/developer"><h2>${python ? "Python Developer" : "Data Engineer"}</h2><span class="location">Leuven, BE</span><span class="job-tags">Vaste job</span></a></article>`,
      );
    });
    const general = await runBelgianSources(
      context({
        source: "vdab",
        selectedSources: ["vdab"],
        searchTerms: ["Python Developer", "Data Engineer"],
        settings: { studentJobsOnly: "0", jobspyResultsWanted: "30" },
      }),
      fetchImpl,
    );
    expect(general.jobs.map((job) => job.title)).toEqual([
      "Python Developer",
      "Data Engineer",
    ]);
    const students = await runBelgianSources(
      context({
        source: "vdab",
        selectedSources: ["vdab"],
        searchTerms: ["Python Developer"],
        settings: { studentJobsOnly: "1", jobspyResultsWanted: "30" },
      }),
      fetchImpl,
    );
    expect(students.jobs).toEqual([]);
  });
  it("parses explicit Student.be contract evidence and geographic coordinates without inventing fields", () => {
    const [job] = parseStudentBe({ res: [student] });
    expect(job.source).toBe("studentbe");
    expect(job.employer).toBe("Fixture employer");
    expect(job.jobUrl).toBe(
      "https://www.student.be/en/student-jobs/company-customer-care/",
    );
    expect(job.locationEvidence?.countryKey).toBe("belgium");
    expect(parseStudentBe({ res: [{ ...student, active: false }] })).toEqual(
      [],
    );
    expect(
      parseStudentBe({
        res: [
          {
            ...student,
            city: "Unknown",
            latitude: undefined,
            longitude: undefined,
          },
        ],
      })[0].locationEvidence?.countryKey,
    ).toBeNull();
  });
  it("parses VDAB public cards, strips tracking, and preserves real employer/location", () => {
    const [job] = parsePortal("vdab", vdab);
    expect(job).toMatchObject({
      title: "Student winkelmedewerker",
      employer: "Fixture shop",
      location: "LEUVEN",
      jobType: "Studentenjob",
    });
    expect(job.jobUrl).not.toContain("?");
  });
  it("reads AGO card headings and ignores navigation links", () => {
    const jobs = parsePortal(
      "ago",
      '<a href="https://www.ago.jobs/nl/jobs/public-services">Public Services</a><a href="https://www.ago.jobs/nl/jobs/student-helper-po-abcdefgh"><h4>Student helper</h4><div class="job-offer-content"><p><i class="icon-pin"></i>Leuven, BE</p><p><i class="icon-contract"></i>Student</p></div></a>',
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      title: "Student helper",
      employer: "AGO Jobs & HR",
      location: "Leuven, BE",
      jobType: "Student",
    });
  });
  it("handles public JSON-LD graphs without accepting off-site posting URLs", () => {
    const html = `<script type="application/ld+json">${JSON.stringify({ "@graph": [{ "@type": "JobPosting", title: "Student developer", hiringOrganization: { name: "Fixture" }, url: "https://www.ago.jobs/nl/jobs/student-developer-abcd1234", jobLocation: { address: { addressLocality: "Gent", addressCountry: "BE" } }, description: "<p>Build accessible software.</p>" }] })}</script>`;
    expect(parsePortal("ago", html)[0]).toMatchObject({
      employer: "Fixture",
      jobDescription: "Build accessible software.",
    });
    expect(
      vacancyUrl("vdab", "https://evil.example/vindeenjob/vacatures/123/x"),
    ).toBeNull();
    expect(vacancyUrl("vdab", "javascript:alert(1)")).toBeNull();
    expect(
      vacancyUrl("ago", "https://www.ago.jobs/nl/jobs/studenten"),
    ).toBeNull();
  });
  it("restricts new portals to Belgium in client and runtime planning", async () => {
    for (const source of manifest.providesSources) {
      expect(
        getSourceLocationPlan(
          source,
          createLocationIntent({ selectedCountry: "belgium" }),
        ).canRun,
      ).toBe(true);
      expect(
        getSourceLocationPlan(
          source,
          createLocationIntent({ selectedCountry: "united kingdom" }),
        ).canRun,
      ).toBe(false);
    }
    const fetchImpl = vi.fn();
    expect(
      (
        await runBelgianSources(
          context({ selectedCountry: "netherlands" }),
          fetchImpl,
        )
      ).success,
    ).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it("reports blocked access honestly without upstream bodies or challenge bypass", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(
        new Response("private upstream body", { status: 403 }),
      );
    const result = await runBelgianSources(context(), fetchImpl);
    expect(result.jobs).toEqual([]);
    expect(result.sourceErrors?.[0]).toContain("blocked or rate-limited");
    expect(JSON.stringify(result)).not.toContain("private upstream body");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
  it("rejects off-portal redirects before making another request", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { location: "https://evil.example/collect" },
      }),
    );
    const result = await runBelgianSources(context(), fetchImpl);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(result.sourceErrors?.[0]).toContain("Unexpected portal host");
  });
  it("keeps AGO's anonymous form session local to one search", async () => {
    const card =
      '<a href="https://www.ago.jobs/nl/jobs/student-helper-po-abcdefgh"><h4>Student helper</h4><p><i class="icon-pin"></i>Leuven, BE</p></a>';
    const fetchImpl = vi.fn().mockImplementation(async (_url, init) =>
      init?.method === "POST"
        ? new Response(JSON.stringify({ vacancies_html: card }))
        : new Response('<meta name="csrf-token" content="fixture-token">', {
            headers: { "set-cookie": "fixture_session=anonymous; HttpOnly" },
          }),
    );
    const result = await runBelgianSources(
      context({
        source: "ago",
        selectedSources: ["ago"],
      }),
      fetchImpl,
    );
    expect(result.jobs).toHaveLength(1);
    expect(fetchImpl.mock.calls[0][1].headers.Cookie).toBeUndefined();
    expect(fetchImpl.mock.calls[1][1].headers.Cookie).toBe(
      "fixture_session=anonymous",
    );
    expect(fetchImpl.mock.calls[1][1].headers["X-CSRF-TOKEN"]).toBe(
      "fixture-token",
    );
    expect(fetchImpl.mock.calls[1][1].body.get("filters[search_term]")).toBe(
      "student",
    );
  });
  it("keeps results and cancellation isolated across simultaneous workspaces", async () => {
    const fetchA = vi
      .fn()
      .mockImplementation(
        async () => new Response(JSON.stringify({ res: [student] })),
      );
    const fetchB = vi.fn();
    const [a, b] = await Promise.all([
      runBelgianSources(context({}), fetchA),
      runBelgianSources(context({ shouldCancel: () => true }), fetchB),
    ]);
    expect(a.jobs).toHaveLength(1);
    expect(b.jobs).toEqual([]);
    expect(fetchB).not.toHaveBeenCalled();
    expect(a.sourceErrors?.[0]).toContain("partial public sample");
  });
  it("continues beyond nonmatching and already imported pages until the new-result budget is met", async () => {
    const fetchImpl = vi.fn().mockImplementation(async (url: string) => {
      if (!url.includes("/api/")) return new Response("");
      const page = Number(new URL(url).searchParams.get("page"));
      const item =
        page === 1
          ? {
              ...student,
              title: "Graduate engineer",
              type: "full_time",
              url: "graduate/",
            }
          : page === 2
            ? { ...student, url: "already-imported/" }
            : { ...student, url: "new-student-job/" };
      return new Response(JSON.stringify({ res: [item] }));
    });
    const result = await runBelgianSources(
      context({
        getExistingJobUrls: async () => [
          "https://www.student.be/en/student-jobs/already-imported/",
        ],
      }),
      fetchImpl,
    );
    expect(result.jobs.map((item) => item.jobUrl)).toEqual([
      "https://www.student.be/en/student-jobs/new-student-job/",
    ]);
    expect(
      fetchImpl.mock.calls.filter(([url]) => url.includes("/api/")),
    ).toHaveLength(3);
  });
  it("collects more than the old 100-card ceiling and stops repeated pages", async () => {
    const fetchImpl = vi.fn().mockImplementation(async (url: string) => {
      if (!url.includes("/api/")) return new Response("");
      const page = Math.min(2, Number(new URL(url).searchParams.get("page")));
      return new Response(
        JSON.stringify({
          res: Array.from({ length: 75 }, (_, i) => ({
            ...student,
            url: `student-${page}-${i}/`,
          })),
        }),
      );
    });
    const result = await runBelgianSources(
      context({
        settings: { studentJobsOnly: "1", jobspyResultsWanted: "300" },
      }),
      fetchImpl,
    );
    expect(result.jobs).toHaveLength(150);
    expect(
      fetchImpl.mock.calls.filter(([url]) => url.includes("/api/")),
    ).toHaveLength(3);
  });
  it("does not let another workspace's imported URLs consume the new-job budget", async () => {
    const fetchImpl = vi.fn().mockImplementation(async (url: string) => {
      if (!url.includes("/api/")) return new Response("");
      const page = Number(new URL(url).searchParams.get("page"));
      return new Response(
        JSON.stringify({
          res: [{ ...student, url: `workspace-job-${page}/` }],
        }),
      );
    });
    const [a, b] = await Promise.all([
      runBelgianSources(
        context({
          getExistingJobUrls: async () => [
            "https://www.student.be/en/student-jobs/workspace-job-1/",
          ],
        }),
        fetchImpl,
      ),
      runBelgianSources(
        context({ getExistingJobUrls: async () => [] }),
        fetchImpl,
      ),
    ]);
    expect(a.jobs[0].jobUrl).toContain("workspace-job-2/");
    expect(b.jobs[0].jobUrl).toContain("workspace-job-1/");
  });
  it("follows same-portal next-page links while retaining search filters", () => {
    const current =
      "https://www.studentjob.be/vacatures?search%5Bkeywords_scope%5D=student";
    expect(
      nextListingUrl(
        "studentjob",
        '<a href="https://evil.example/vacatures?page=2">Next</a><a href="/vacatures?page=2">2</a>',
        current,
      ),
    ).toBe(
      "https://www.studentjob.be/vacatures?page=2&search%5Bkeywords_scope%5D=student",
    );
    expect(
      nextListingUrl(
        "studentjob",
        '<a href="https://evil.example/vacatures?page=2">Next</a><a href="/account?page=2">Next</a><a href="http://[">Bad</a>',
        current,
      ),
    ).toBeNull();
  });
});
