---
id: belgian
title: Belgian job portals
description: Search Belgian public job listings using the existing JobOps workflow, with an optional student-employment filter.
sidebar_position: 18
---

## What it is

The Belgian extractor adds Student.be, VDAB, AGO Jobs & HR, StudentJob.be, StepStone Belgium, Jobat, Actiris, Le Forem, ICTjob Belgium, EnglishJobs.be, imec.istart, Wellfound Belgium and RemJobs to the existing source picker. LinkedIn, Indeed and Glassdoor continue to use JobSpy with Belgium selected.

Each portal is a separate source option and job label. The integration reads bounded public listing samples and available JobPosting structured data. It does not guarantee that every listed portal is accessible or that all vacancies are collected. Dynamic, protected and membership-only pages may require manual browsing or the existing manual job import.

## Why it exists

Belgian student vacancies appear on local portals that the UK-focused defaults did not cover. The same search, score, tailor and track workflow can now use these sources. UK-only sources remain available for UK searches and are incompatible with Belgium.

## How to use it

1. Start JobOps and sign in to your existing workspace.
2. On onboarding, choose **Belgium**, optionally enter cities such as Leuven or Brussels, and review **Only student employment**. Belgium is initially selected, and student-only filtering is off by default. Existing saved settings are not automatically migrated.
3. Finish the AI and resume steps normally.
4. Open **Find jobs** and click **Set up a Belgian student-job search**. This saves Belgium, student keywords and strict country matching as your workspace's search defaults, clears old city/radius preferences, and selects Student.be, VDAB, AGO, StudentJob.be, LinkedIn and Indeed. It does not start a search.
5. In Configure details, review country, cities, workplace style and **Where should Job Ops search?**. Add or remove portals as needed.
6. Review **Only student employment**. Changes are saved for future searches in the current workspace, including searches started through the API. This is a workspace preference, not part of an individual saved-search preset.
7. Start the run. Review source warnings alongside the results. A failed or partial source is not proof that its website has no vacancies.

The student filter defaults to **off**. When unchecked, regular employment and student employment are both eligible; relevance comes from your search terms and ranking. When enabled, it requires explicit student-role or student-contract evidence in the title or employment type. Internships, graduate jobs and roles such as student-services manager are excluded. It does not infer student eligibility or work authorization. Disable it for general employment or internships.

### Collection limits and privacy

- Only Belgium is supported by these portal sources. Selecting another country makes them incompatible in both client and server planning.
- Student.be reads up to 40 listing pages; AGO and StudentJob.be read up to 10 pages. StudentJob.be follows the site's published pagination links. Other portals currently read one public listing page. Each source checks at most 1,500 unique candidate cards and eight detail pages, and returns up to the configured result budget (maximum 500 new matches per source).
- Collection continues past nonmatching and already imported vacancies until the new-match budget or collection limit is reached. Repeated pages stop collection. Existing URLs are resolved within the active workspace, so another workspace's imports do not reduce your coverage.
- City/country matching is applied before a vacancy consumes the result allowance. Nationwide cards outside your requested area do not fill the budget and prematurely end collection.
- Student.be uses the public JSON listing endpoint used by its website. AGO uses its public search form's AJAX endpoint with an anonymous, run-local cookie/CSRF session; this session is discarded after the search. Other sources read public HTML/JSON-LD; StudentJob.be uses its public keyword-search form.
- VDAB, AGO, StepStone, Jobat, ICTjob, EnglishJobs and StudentJob.be use each requested search term in their public search URLs. General searches never silently substitute a student query. Student.be remains a specialist student portal; selecting it does not constrain other sources. Some other portals still provide bounded public samples with local keyword matching.
- General portals are collected before specialist student portals when student-only filtering is off. Collection has an eight-minute budget and returns completed matches with partial-coverage warnings before the pipeline's source deadline.
- Narrow titles or city lists deliberately narrow discovery; ranking preferences affect scoring instead. For any student job across Belgium, use **Set up a Belgian student-job search**, leave Cities empty, and increase **Max jobs discovered** in Run settings if needed. For general software employment, leave student-only unchecked and enter titles such as Python Developer or Data Engineer.
- Requests have time and response-size limits. Only HTTPS redirects within the selected portal are followed. No CAPTCHA, login, paywall or rate-limit bypass is attempted.
- No account credentials, resume, contact details or saved application answers are sent to these portals. Job links point back to the original website; applying stays under your control.
- Source definitions are global public metadata. Results and settings use the existing tenant/workspace-scoped pipeline and repositories. The extractor keeps no shared user cache, browser session or disk state.
- Public cards can omit employers, locations or full descriptions. Missing employers display as **Not specified**. Unknown locations may be rejected by strict location filtering; the extractor does not invent a country from the portal name.

For a read-only public-source smoke check from the repository root:

```powershell
node node_modules/tsx/dist/cli.mjs --tsconfig orchestrator/tsconfig.json scripts/check-belgian-portals.ts
```

Use Node 22. This check reads public pages and prints coverage warnings; it does not read your profile or write jobs to your database.


### Belgium edition defaults

The application is branded **BeEmployed** in its interface and browser title. Internal package names, storage keys, project folder and upstream links retain their existing identifiers so saved settings and sessions remain compatible.

The search UI defaults to Belgium and offers Belgium as its market. City examples use Brussels, Antwerp and Ghent. Only portals compatible with Belgium appear in new-search controls; international portals remain where their configured coverage includes Belgium. Availability does not guarantee every portal returns results: public-page restrictions and partial-coverage warnings still apply. Historical jobs keep their original source labels.

UK sponsor-registry badges and their display setting are hidden because that registry does not establish Belgian work authorization. Confirm any employer support from the vacancy or employer. Student-only filtering remains off unless you select it. Saved results, run names, CVs and AI credentials are unchanged.

## Common problems

- **Portal unavailable for this country:** select Belgium. Netherlands and UK searches use their own compatible sources.
- **Blocked, dynamic or no readable cards:** open the warning's portal URL and use manual job import for a vacancy you find. Changing the country does not bypass access restrictions.
- **Partial sample with zero jobs kept:** the sample may contain no explicit student employment or may not match your keywords. Try broader terms or review the portal manually.
- **Missing jobs from a city:** sample sizes are bounded and location evidence can be incomplete. Unknown locations are excluded by strict matching. Review your city settings and source warnings.
- **Internships missing:** Only student employment deliberately excludes internships. Turn it off when searching for internships.
- **LinkedIn/Indeed fail locally:** those sources still require the existing JobSpy/Python setup; see its guide below.

## Related pages

- [Extractor overview](/docs/next/extractors/overview)
- [JobSpy setup](/docs/next/extractors/jobspy)
- [Orchestrator workflow](/docs/next/features/orchestrator)
- [Feature overview and manual import](/docs/next/features/overview)
