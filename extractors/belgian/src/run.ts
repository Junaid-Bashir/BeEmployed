import {
  BELGIAN_SOURCES,
  type BelgianSourceId,
  isBelgianSource,
} from "@shared/belgian-sources.js";
import { matchJobLocationIntent } from "@shared/job-matching.js";
import { buildLocationEvidence } from "@shared/location-domain.js";
import { isStudentEmployment } from "@shared/student-jobs.js";
import type {
  ExtractorRunResult,
  ExtractorRuntimeContext,
} from "@shared/types/extractors";
import type { CreateJobInput } from "@shared/types/jobs";
import { JSDOM } from "jsdom";

type Row = Record<string, unknown>;
const record = (value: unknown): Row =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : {};
const string = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";
const clean = (value: string) => value.replace(/\s+/g, " ").trim();
const MAX_BYTES = 3_000_000;
const MAX_DETAILS = 8;
const MAX_CANDIDATES = 1500;
const MAX_PAGES: Partial<Record<BelgianSourceId, number>> = {
  studentbe: 40,
  studentjob: 10,
  ago: 10,
};
const BELGIAN_CITIES =
  /\b(?:brussel(?:s)?|bruxelles|leuven|gent|ghent|antwerpen|antwerp|liege|liège|namur|namen|charleroi|mons|bergen|hasselt|mechelen|kortrijk|brugge|bruges|tournai|doornik|ekeren|sint-truiden|gosselies|jambes|oostakker|destelbergen)\b/i;

export function vacancyUrl(
  source: BelgianSourceId,
  raw: string,
): string | null {
  try {
    const url = new URL(raw, BELGIAN_SOURCES[source].url);
    const expected = new URL(BELGIAN_SOURCES[source].url);
    if (
      url.pathname.replace(/\/$/, "") === expected.pathname.replace(/\/$/, "")
    )
      return null;
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.hostname !== expected.hostname ||
      !new RegExp(BELGIAN_SOURCES[source].vacancyPath).test(url.pathname)
    )
      return null;
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function htmlText(html: string): string {
  const dom = new JSDOM(html);
  dom.window.document
    .querySelectorAll("script,style,nav,footer")
    .forEach((element) => {
      element.remove();
    });
  const text = clean(dom.window.document.body.textContent ?? "").slice(
    0,
    30_000,
  );
  dom.window.close();
  return text;
}
function countryFor(location: string, country = ""): string | null {
  if (/^(BE|belgium|belgique|belgië)$/i.test(country)) return "belgium";
  if (country) return country;
  if (
    /\b(?:belgium|belgique|belgië)\b|,\s*BE$/i.test(location) ||
    BELGIAN_CITIES.test(location)
  )
    return "belgium";
  return null;
}
function job(
  source: BelgianSourceId,
  input: {
    title: string;
    url: string;
    employer?: string;
    location?: string;
    country?: string;
    description?: string;
    jobType?: string;
    datePosted?: string;
  },
): CreateJobInput | null {
  const url = vacancyUrl(source, input.url);
  if (!url || !input.title) return null;
  const location = clean(input.location ?? "");
  return {
    source,
    title: clean(input.title).slice(0, 500),
    employer: clean(input.employer ?? "") || "Not specified",
    jobUrl: url,
    applicationLink: url,
    location: location || undefined,
    jobDescription: input.description?.slice(0, 30_000),
    jobType: input.jobType,
    datePosted: input.datePosted,
    locationEvidence: buildLocationEvidence({
      location,
      country: countryFor(location, input.country),
      source,
      evidenceQuality: "exact",
      sourceNotes: ["bounded-public-sample"],
    }),
  };
}

export function parseStudentBe(value: unknown): CreateJobInput[] {
  const rows = record(value).res;
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((raw) => {
    const item = record(raw);
    if (item.active === false) return [];
    const result = job("studentbe", {
      title: string(item.title),
      url: string(item.url),
      employer: string(record(item.company).name),
      location: string(item.city),
      country:
        /^(antwerpen|brabant.?wallon|brussels|bruxelles|brussel|hainaut|liege|liège|limburg|luxembourg|namur|oost.?vlaanderen|vlaams.?brabant|west.?vlaanderen)$/i.test(
          string(item.province),
        )
          ? "belgium"
          : undefined,
      jobType: string(item.type),
      datePosted: string(item.item_date),
    });
    return result ? [result] : [];
  });
}

export function parsePortal(
  source: BelgianSourceId,
  html: string,
  detailUrl?: string,
): CreateJobInput[] {
  const dom = new JSDOM(html);
  const doc = dom.window.document;
  const jobs: CreateJobInput[] = [];
  const visit = (value: unknown, depth = 0) => {
    if (depth > 12) return;
    if (Array.isArray(value)) {
      value.slice(0, 300).forEach((item) => {
        visit(item, depth + 1);
      });
      return;
    }
    const item = record(value);
    const types = Array.isArray(item["@type"])
      ? item["@type"]
      : [item["@type"]];
    if (types.includes("JobPosting")) {
      const location = record(
        Array.isArray(item.jobLocation)
          ? item.jobLocation[0]
          : item.jobLocation,
      );
      const address = record(location.address);
      const result = job(source, {
        title: string(item.title),
        url: string(item.url) || detailUrl || "",
        employer: string(record(item.hiringOrganization).name),
        location: [
          string(address.addressLocality),
          string(address.addressRegion),
          string(address.addressCountry) ||
            string(record(address.addressCountry).name),
        ]
          .filter(Boolean)
          .join(", "),
        country:
          string(address.addressCountry) ||
          string(record(address.addressCountry).name),
        description: htmlText(string(item.description)),
        jobType: Array.isArray(item.employmentType)
          ? item.employmentType.join(", ")
          : string(item.employmentType),
        datePosted: string(item.datePosted),
      });
      if (result) jobs.push(result);
    }
    for (const key of ["@graph", "itemListElement", "item", "mainEntity"])
      if (item[key]) visit(item[key], depth + 1);
  };
  doc
    .querySelectorAll('script[type="application/ld+json"]')
    .forEach((script) => {
      try {
        visit(JSON.parse(script.textContent ?? ""));
      } catch {
        /* malformed publisher data */
      }
    });
  if (!detailUrl) {
    for (const anchor of doc.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      const url = vacancyUrl(source, anchor.getAttribute("href") ?? "");
      if (!url) continue;
      if (source === "ago" && !anchor.querySelector("h4")) continue;
      const card =
        anchor.closest(
          ".product-tile, .job-opening__item, article, [data-testid='job-item'], .job-offer, .job-offer-item, .job-item, .job, li",
        ) ?? anchor;
      const title = clean(
        (
          card.querySelector(".product-title,h2,h3,h4,[itemprop='title']") ??
          anchor
        ).textContent ?? "",
      );
      if (
        !title ||
        /^(apply|bekijk|view|lees|solliciteer)/i.test(title) ||
        title.length > 500
      )
        continue;
      const employer =
        source === "ago"
          ? "AGO Jobs & HR"
          : source === "vdab"
            ? card.querySelector(".location-job strong")?.textContent
            : card.querySelector(
                "[itemprop='hiringOrganization'],[data-at='job-item-company-name'],.company,.employer,.company-name",
              )?.textContent ||
              card.querySelector("img[title]")?.getAttribute("title");
      const location =
        source === "ago"
          ? card.querySelector(".icon-pin")?.parentElement?.textContent
          : source === "vdab"
            ? card.querySelector(".location-job strong:last-child")?.textContent
            : source === "studentjob"
              ? card.querySelector(".nyc-icon-location")?.parentElement
                  ?.textContent
              : card.querySelector(
                  "[itemprop='jobLocation'],[data-at='job-item-location'],.location,.city",
                )?.textContent;
      const contract = clean(
        card.querySelector(".job-tags")?.textContent ??
          card.querySelector(".icon-contract")?.parentElement?.textContent ??
          card.getAttribute("data-job-opening-employment") ??
          "",
      );
      const result = job(source, {
        title,
        url,
        employer: employer ?? undefined,
        location: location ?? undefined,
        jobType: contract,
        description: clean(card.textContent ?? "").slice(0, 5000),
      });
      if (result) jobs.push(result);
    }
  }
  dom.window.close();
  return [...new Map(jobs.map((item) => [item.jobUrl, item])).values()];
}

async function readPublic(
  url: string,
  source: BelgianSourceId,
  fetchImpl: typeof fetch,
  request?: {
    method: "POST";
    headers: Record<string, string>;
    body: URLSearchParams;
  },
): Promise<string> {
  const expectedHost = new URL(BELGIAN_SOURCES[source].url).hostname;
  let current = new URL(url);
  let response: Response | undefined;
  for (let hop = 0; hop < 4; hop++) {
    if (
      current.protocol !== "https:" ||
      current.hostname !== expectedHost ||
      current.username ||
      current.password
    )
      throw new Error("Unexpected portal host.");
    response = await fetchImpl(current.toString(), {
      ...request,
      signal: AbortSignal.timeout(15_000),
      headers: {
        "User-Agent": "JobOps/0.14 public-job-search",
        Accept: "text/html,application/json",
        ...request?.headers,
      },
      redirect: "manual",
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    const target = response.headers.get("location");
    await response.body?.cancel();
    if (!target || hop === 3)
      throw new Error("Public portal redirected too many times.");
    current = new URL(target, current);
  }
  if (!response) throw new Error("Empty public response.");
  if (!response.ok)
    throw new Error(
      response.status === 403 || response.status === 429
        ? "Public access blocked or rate-limited; open the portal manually."
        : `Public request failed (HTTP ${response.status}).`,
    );
  if (Number(response.headers.get("content-length")) > MAX_BYTES)
    throw new Error("Public response exceeded the size limit.");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Empty public response.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      size += result.value.byteLength;
      if (size > MAX_BYTES)
        throw new Error("Public response exceeded the size limit.");
      chunks.push(result.value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (
    /cf-chl-|verify you are human|captcha-container|just a moment\.\.\./i.test(
      text,
    )
  )
    throw new Error(
      "Public access requires a browser/security check; no challenge bypass is attempted.",
    );
  if (new URL(url).hostname !== new URL(BELGIAN_SOURCES[source].url).hostname)
    throw new Error("Unexpected portal host.");
  return text;
}

/** AGO's own public listing form uses an anonymous CSRF session, never user credentials. */
async function readAgoListings(
  url: string,
  fetchImpl: typeof fetch,
  page = 1,
): Promise<string> {
  let cookies = "";
  const anonymousFetch: typeof fetch = async (input, init) => {
    const response = await fetchImpl(input, init);
    cookies =
      response.headers
        .getSetCookie()
        .map((value) => value.split(";")[0])
        .join("; ") || cookies;
    return response;
  };
  const html = await readPublic(url, "ago", anonymousFetch);
  const dom = new JSDOM(html);
  const csrf = dom.window.document
    .querySelector('meta[name="csrf-token"]')
    ?.getAttribute("content");
  dom.window.close();
  if (!csrf || !cookies) return html;
  const search = new URL(url).searchParams.get("search_term") || "";
  const response = await readPublic(
    "https://www.ago.jobs/nl/jobs/alle-jobs",
    "ago",
    anonymousFetch,
    {
      method: "POST",
      headers: {
        Cookie: cookies,
        "X-CSRF-TOKEN": csrf,
        "X-Requested-With": "XMLHttpRequest",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        "filters[search_term]": search,
        "filters[display]": "block",
        "filters[page]": String(page),
      }),
    },
  );
  const value = record(JSON.parse(response));
  return string(value.vacancies_html);
}

/** Follow only the portal's published pagination, retaining the current keyword query. */
export function nextListingUrl(
  source: BelgianSourceId,
  html: string,
  currentUrl: string,
): string | null {
  const current = new URL(currentUrl);
  const nextPage = (Number(current.searchParams.get("page")) || 1) + 1;
  const dom = new JSDOM(html);
  try {
    for (const anchor of dom.window.document.querySelectorAll("a[href]")) {
      const href = anchor.getAttribute("href") ?? "";
      if (!URL.canParse(href, current)) continue;
      const target = new URL(href, current);
      if (
        target.protocol !== "https:" ||
        target.hostname !== new URL(BELGIAN_SOURCES[source].url).hostname ||
        target.username ||
        target.password ||
        target.pathname !== current.pathname ||
        Number(target.searchParams.get("page")) !== nextPage
      )
        continue;
      for (const [key, value] of current.searchParams)
        if (key !== "page") target.searchParams.set(key, value);
      target.hash = "";
      return target.toString();
    }
    return null;
  } finally {
    dom.window.close();
  }
}

/** Use the requested roles, never a hidden student query for general employment. */
export function portalSearchUrls(
  source: BelgianSourceId,
  searchTerms: string[],
  studentOnly: boolean,
): string[] {
  const terms = [
    ...new Set(searchTerms.map((term) => term.trim()).filter(Boolean)),
  ];
  if (!terms.length && studentOnly) terms.push("student");
  const urls = terms.map((term) => {
    const url = new URL(BELGIAN_SOURCES[source].url);
    const slug = encodeURIComponent(term.toLowerCase().replace(/\s+/g, "-"));
    if (source === "vdab") url.pathname = `/vindeenjob/jobs/${slug}`;
    if (source === "stepstonebe") url.pathname = `/jobs/${slug}`;
    if (source === "englishjobs") url.pathname = `/jobs/${slug}`;
    if (source === "jobat") url.pathname = `/nl/jobs/functietitels/${slug}`;
    if (source === "ictjob") url.searchParams.set("keywords", term);
    if (source === "ago") url.searchParams.set("search_term", term);
    if (source === "studentjob")
      url.searchParams.set("search[keywords_scope]", term);
    return url.toString();
  });
  return [...new Set(urls.length ? urls : [BELGIAN_SOURCES[source].url])];
}

export async function runBelgianSources(
  context: ExtractorRuntimeContext,
  fetchImpl: typeof fetch = fetch,
): Promise<ExtractorRunResult> {
  if (context.selectedCountry && context.selectedCountry !== "belgium")
    return {
      success: false,
      jobs: [],
      error: "Belgian portals require Belgium as the search country.",
    };
  const jobs = new Map<string, CreateJobInput>();
  const sourceErrors: string[] = [];
  const deadline = Date.now() + 8 * 60 * 1000;
  const shouldStop = () => context.shouldCancel?.() || Date.now() >= deadline;
  const wanted = Math.max(
    1,
    Math.min(500, Number(context.settings.jobspyResultsWanted) || 50),
  );
  const existing = new Set((await context.getExistingJobUrls?.()) ?? []);
  const studentOnly = ["1", "true"].includes(
    context.settings.studentJobsOnly ?? "",
  );
  const terms = context.searchTerms.map((term) =>
    term
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean),
  );
  const sources = context.selectedSources.filter(isBelgianSource);
  if (!studentOnly)
    sources.sort(
      (a, b) =>
        Number(a === "studentbe" || a === "studentjob") -
        Number(b === "studentbe" || b === "studentjob"),
    );
  for (const source of sources) {
    if (shouldStop()) break;
    const portal = BELGIAN_SOURCES[source];
    context.onProgress?.({
      phase: "list",
      currentUrl: portal.url,
      detail: `Reading public listings from ${portal.label}`,
    });
    try {
      const seen = new Set<string>();
      let details = 0;
      let kept = 0;
      const pages = MAX_PAGES[source] ?? 1;
      for (const initialUrl of portalSearchUrls(
        source,
        context.searchTerms,
        studentOnly,
      )) {
        if (kept >= wanted || seen.size >= MAX_CANDIDATES || shouldStop())
          break;
        let listingUrl: string | null = initialUrl;
        for (
          let page = 1;
          page <= pages && kept < wanted && seen.size < MAX_CANDIDATES;
          page++
        ) {
          if (shouldStop()) break;
          const url =
            source === "studentbe"
              ? `https://www.student.be/api/v1/student_jobs/filter?page=${page}`
              : listingUrl;
          if (!url) break;
          const text =
            source === "ago"
              ? await readAgoListings(url, fetchImpl, page)
              : await readPublic(url, source, fetchImpl);
          const next =
            source === "studentbe"
              ? parseStudentBe(JSON.parse(text))
              : parsePortal(source, text);
          if (!next.length) break;
          const fresh = next.filter((item) => !seen.has(item.jobUrl));
          if (!fresh.length) break;
          for (let item of fresh) {
            if (seen.size >= MAX_CANDIDATES || kept >= wanted) break;
            seen.add(item.jobUrl);
            if (shouldStop()) break;
            // Existing vacancies must not consume the new-result budget on subsequent runs.
            if (existing.has(item.jobUrl)) continue;
            if (details < MAX_DETAILS) {
              details++;
              try {
                const text = await readPublic(item.jobUrl, source, fetchImpl);
                const full = parsePortal(source, text, item.jobUrl).find(
                  (candidate) => candidate.jobUrl === item.jobUrl,
                );
                if (full)
                  item = {
                    ...item,
                    ...full,
                    location: full.location || item.location,
                    jobType: full.jobType || item.jobType,
                    locationEvidence: full.locationEvidence?.countryKey
                      ? full.locationEvidence
                      : item.locationEvidence,
                  };
              } catch {
                /* list facts remain valid; no upstream body is retained */
              }
            }
            const haystack = clean(
              `${item.title} ${item.jobType ?? ""} ${item.jobDescription ?? ""}`,
            )
              .normalize("NFD")
              .replace(/\p{Diacritic}/gu, "")
              .toLowerCase()
              .replace(/_/g, " ");
            if (studentOnly && !isStudentEmployment(item)) continue;
            if (
              terms.length &&
              !terms.some((words) =>
                words.every((word) => haystack.includes(word)),
              )
            )
              continue;
            // Count matches in the requested area, rather than filling the
            // allowance with nationwide cards that the pipeline will discard.
            if (
              context.locationIntent &&
              !matchJobLocationIntent(item, context.locationIntent).matched
            )
              continue;
            jobs.set(item.jobUrl, item);
            kept++;
          }
          context.onProgress?.({
            phase: "list",
            currentUrl: url,
            listPagesProcessed: page,
            jobCardsFound: seen.size,
            detail: `${portal.label}: ${seen.size} listings checked, ${kept} new matches.`,
          });
          if (source !== "studentbe" && source !== "ago") {
            listingUrl = nextListingUrl(source, text, url);
            if (!listingUrl) break;
          }
        }
      }
      sourceErrors.push(
        `${portal.label}: ${seen.size ? `partial public sample (${seen.size} unique listing cards read, ${kept} new matches kept); complete portal coverage is not guaranteed` : "no readable public vacancy cards; use the portal manually (this is not a confirmed zero-result search)"}. ${portal.url}`,
      );
      context.onProgress?.({
        phase: "list",
        currentUrl: portal.url,
        jobCardsFound: seen.size,
        detail: `${portal.label}: public sample complete; coverage details are in source warnings.`,
      });
    } catch (error) {
      const reason =
        error instanceof Error &&
        /^(Public |Empty public|Unexpected portal)/.test(error.message)
          ? error.message
          : "Could not read the public listings. Try the portal manually.";
      sourceErrors.push(`${portal.label}: ${reason} ${portal.url}`);
    }
  }
  if (Date.now() >= deadline)
    sourceErrors.push(
      "Belgian portals: search time budget reached; completed results were retained. Coverage is partial.",
    );
  return { success: true, jobs: [...jobs.values()], sourceErrors };
}
