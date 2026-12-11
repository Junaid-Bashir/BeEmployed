---
id: beemployed
title: BeEmployed
description: An AI-assisted job-search workspace focused on Belgium.
sidebar_position: 1
---

# BeEmployed 🇧🇪

**Find opportunities across Belgium. Understand your fit. Keep your job search organised.**

A Belgium-focused adaptation of [JobOps](https://github.com/DaKheera47/job-ops), originally created by [Shaheer Sarfaraz](https://github.com/DaKheera47) and its contributors.

![BeEmployed dashboard with Belgian vacancies and an AI-generated job brief](assets/screenshots/dashboard.jpg)

## What it is

A self-hosted assistant that brings vacancies into one workspace and uses your configured AI provider to assess them against your CV, skills, and experience.

- **Search Belgium:** local city examples, a Brussels-centred map, and Belgium-compatible portal choices.
- **Assess fit:** AI match scores, job summaries, requirements, and missing information.
- **Organise searches:** separate result tabs for each run, with names that persist after restarting.
- **Prepare applications:** review a role, tailor your CV, and track your application.
- **Choose your search:** general employment, internships, graduate opportunities, or optional student-only filtering.
- **Bring your AI provider:** configure a supported provider during onboarding. Availability depends on your installation and credentials.

You choose where to apply and submit applications yourself. AI scores are suggestions, not guarantees of eligibility, suitability, interviews, or offers.

## Why it exists

Searching the same websites can mean missing opportunities elsewhere. This adaptation focuses the existing JobOps workflow on Belgium, so you can spend less time repeating searches and more time reviewing relevant roles.

### Belgian sources

| Sources | Focus |
| --- | --- |
| VDAB, Actiris, Le Forem | Regional Belgian vacancy portals |
| AGO, Jobat, StepStone Belgium | General employment |
| ICTjob Belgium, EnglishJobs.be | Specialist searches |
| imec.istart Job Board, Wellfound Belgium, RemJobs | Startup, technology, or remote opportunities |
| Student.be, StudentJob.be | Student and early-career opportunities |
| LinkedIn, Indeed, Glassdoor and other compatible integrations | Belgium searches, subject to configuration and access limits |

A listed integration does **not** search every vacancy or always return results. Some portals provide bounded public-page samples. Dynamic pages, access restrictions, incomplete vacancy details, and rate limits reduce coverage. Review each run's warnings and the [Belgian portal guide](docs-site/docs/extractors/belgian.md).

UK-only portals are excluded from the new-search picker. UK sponsor-registry badges are hidden because that registry is not evidence of Belgian employer support. Historical source identifiers remain intact.

## How to use it

### Run from source with Docker

Install and start Docker Desktop (or Docker Engine with BuildKit), then run:

```powershell
git clone https://github.com/Junaid-Bashir/BeEmployed.git
cd BeEmployed
docker build -t beemployed:local .
docker run -d --name beemployed -p 127.0.0.1:3005:3001 -v beemployed-data:/app/data -v beemployed-codex:/app/codex-home -e CODEX_HOME=/app/codex-home beemployed:local
```

Open [http://localhost:3005](http://localhost:3005), create your account, and follow onboarding.

Build this repository locally: the upstream JobOps prebuilt container does not include these changes. These commands create a separate installation with fresh data; they do not import an existing local database or CV. The dashboard is bound to your own computer.

```powershell
docker stop beemployed
docker start beemployed
```

Named volumes persist application data and optional Codex authentication. Back them up before changing or removing volumes.

### Develop locally on Windows

Use Node.js 22, npm, Git, and Python 3.11 or newer. From the repository root:

```powershell
npm ci
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r extractors/jobspy/requirements.txt
$env:DATA_DIR = Join-Path $PWD 'data'
$env:PYTHON_PATH = Join-Path $PWD '.venv\Scripts\python.exe'
$env:PORT = '3005'
npm --workspace orchestrator run build:client
npm --workspace orchestrator run start
```

Open [http://localhost:3005](http://localhost:3005). For live development, use `npm --workspace orchestrator run dev` instead of the last two commands. PDF renderers and some integrations need additional dependencies; see the upstream guides below. Back up existing installations before explicit database migrations.

### Set up your first search

1. Create your local account.
2. Add your CV or connect a supported resume source.
3. Configure an AI provider and verify its connection. Provider requests may incur charges.
4. Review Belgium as the market. Choose cities or a map radius, job titles, workplace preferences, and portals.
5. Leave **Only student employment** off for general searches. Enable it only for explicit student employment; it excludes internships and graduate roles.
6. Run the search and review warnings, job briefs, and match assessments.
7. Rename the run tab to identify it later. Clear its name to restore the date/time label.
8. Review and tailor an application for a role you want to pursue.

AI features send required information to your configured provider; resume import and tailoring can include CV content. This is not an entirely offline workflow unless you configure suitable local services. Do not upload environment files, databases, CVs, provider keys, or login caches to GitHub. Application data stays in the configured data directory or Docker volume.

## Common problems

- **Too few matches:** broaden titles or locations, leave student-only filtering off unless needed, and inspect warnings. A larger result budget cannot bypass access restrictions.
- **A portal is blocked:** open the original website and manually import a vacancy. The app does not bypass login, CAPTCHA, paywalls, or rate limits.
- **LinkedIn or Indeed fails locally:** confirm JobSpy dependencies are installed and `PYTHON_PATH` points to the correct interpreter.
- **Old branding appears:** rebuild the client or local container, then refresh.
- **Port 3005 is already in use:** stop your existing instance or choose a different host port. Keep one process per local data directory.
- **AI or PDF generation fails:** verify provider credentials and the dependencies required by your renderer.

## Related pages

- [Belgian portal limits](docs-site/docs/extractors/belgian.md)
- [Search workflow and run tabs](docs-site/docs/features/orchestrator.md)
- [JobSpy configuration](docs-site/docs/extractors/jobspy.md)
- [Upstream self-hosting guide](https://jobops.dakheera47.com/docs/getting-started/self-hosting)
- [Upstream documentation](https://jobops.dakheera47.com/docs/)
- [Contributor guide](CONTRIBUTING.md) — inherited from upstream; review its contributor terms before submitting changes.

### Project status

An independently maintained adaptation, not the official JobOps hosted service. Bugs, incomplete portal coverage, and breaking upstream changes are possible. Issues and improvements to Belgian sources, matching, accessibility, and documentation are welcome.

Internal package names, environment variables, storage keys, and some service identifiers retain `jobops` / `job-ops` for compatibility. The visible application name is BeEmployed.

### License and credits

This repository retains the upstream [LICENSE](LICENSE): **GNU AGPLv3 with the Commons Clause condition**. See the complete license for its terms; this adaptation does not replace or remove them.

Original project: [JobOps by Shaheer Sarfaraz and contributors](https://github.com/DaKheera47/job-ops). Belgium-focused adaptation: [Junaid Bashir](https://github.com/Junaid-Bashir).

Thanks also to the upstream dependencies and communities, including [JobSpy](https://github.com/Bunsly/JobSpy) and [Reactive Resume](https://github.com/AmruthPillai/Reactive-Resume).
