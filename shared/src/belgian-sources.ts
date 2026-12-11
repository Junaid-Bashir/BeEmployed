/** Public Belgian portals. Registry data is global; searches and results are run-local. */
export const BELGIAN_SOURCE_IDS = [
  "studentbe",
  "vdab",
  "ago",
  "studentjob",
  "stepstonebe",
  "jobat",
  "actiris",
  "leforem",
  "ictjob",
  "englishjobs",
  "imecistart",
  "wellfoundbe",
  "remjobs",
] as const;
export type BelgianSourceId = (typeof BELGIAN_SOURCE_IDS)[number];
export const BELGIAN_SOURCES: Record<
  BelgianSourceId,
  { label: string; url: string; vacancyPath: string }
> = {
  studentbe: {
    label: "Student.be",
    url: "https://www.student.be/en/student-jobs/",
    vacancyPath: "^/en/student-jobs/[^/]+/?$",
  },
  vdab: {
    label: "VDAB",
    url: "https://www.vdab.be/vindeenjob/vacatures",
    vacancyPath: "^/vindeenjob/vacatures/\\d+/",
  },
  ago: {
    label: "AGO Jobs & HR",
    url: "https://www.ago.jobs/nl/jobs/alle-jobs",
    vacancyPath: "^/nl/jobs/.+-[a-z0-9]{8}/?$",
  },
  studentjob: {
    label: "StudentJob.be",
    url: "https://www.studentjob.be/vacatures",
    vacancyPath: "^/vacatures/\\d+",
  },
  stepstonebe: {
    label: "StepStone Belgium",
    url: "https://www.stepstone.be/jobs",
    vacancyPath: "^/jobs--.+\\.html$",
  },
  jobat: {
    label: "Jobat",
    url: "https://www.jobat.be/nl/jobs",
    vacancyPath: "^/nl/jobs/.+/job_\\d+",
  },
  actiris: {
    label: "Actiris",
    url: "https://www.actiris.brussels/fr/citoyens/offres-d-emploi/",
    vacancyPath: "^/.*(?:offre|vacature).+\\d+",
  },
  leforem: {
    label: "Le Forem",
    url: "https://www.leforem.be/recherche-offres/resultat-recherche-offre",
    vacancyPath: "^/recherche-offres/offre-detail/",
  },
  ictjob: {
    label: "ICTjob Belgium",
    url: "https://www.ictjob.be/en/search-it-jobs",
    vacancyPath: "^/(?:en|nl|fr)/job/",
  },
  englishjobs: {
    label: "EnglishJobs.be",
    url: "https://englishjobs.be/",
    vacancyPath: "^/[^/]+/[0-9a-f]{12,}",
  },
  imecistart: {
    label: "imec.istart Job Board",
    url: "https://jobs.imecistart.com/jobs",
    vacancyPath: "^/companies/[^/]+/jobs/",
  },
  wellfoundbe: {
    label: "Wellfound Belgium",
    url: "https://wellfound.com/location/belgium",
    vacancyPath: "^/jobs/\\d+",
  },
  remjobs: {
    label: "RemJobs",
    url: "https://www.remjobs.works/jobs/belgium",
    vacancyPath: "^/jobs/[^/]+/?$",
  },
};
export function isBelgianSource(source: string): source is BelgianSourceId {
  return BELGIAN_SOURCE_IDS.includes(source as BelgianSourceId);
}
export const BELGIAN_STUDENT_SOURCE_DEFAULTS = [
  "studentbe",
  "vdab",
  "ago",
  "studentjob",
  "linkedin",
  "indeed",
] as const;
