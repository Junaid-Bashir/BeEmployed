/** Student employment requires explicit title/contract evidence, not merely serving students. */
export function isStudentEmployment(job: {
  title: string;
  jobType?: string;
}): boolean {
  const text = `${job.title} ${job.jobType ?? ""}`
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/_/g, " ");
  if (
    /\b(intern(?:ship)?|stage|stagiair\w*|traineeship|graduate programme)\b/.test(
      text,
    )
  )
    return false;
  if (
    /\bstudent\s+(?:advisor|adviser|counsellor|counselor|services|recruitment|affairs|support officer)\b/.test(
      text,
    )
  )
    return false;
  if (
    /^(student|student_job|studentenjob|jobstudent)$/i.test(
      job.jobType?.trim() ?? "",
    )
  )
    return true;
  return /\b(jobstudent\w*|studentenjob\w*|student\s+job|student\s+employment|job\s+etudiant\w*|etudiant\w*|werkstudent\w*|working\s+student|student(?:e)?\s+\S+)/.test(
    text,
  );
}
