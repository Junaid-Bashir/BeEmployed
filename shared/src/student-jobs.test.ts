import { describe, expect, it } from "vitest";
import { isStudentEmployment } from "./student-jobs";

describe("student employment filter", () => {
  it.each([
    "Jobstudent verkoop",
    "Student Legal Tech & AI",
    "Job étudiant caisse",
    "Étudiant serveur",
    "Working student developer",
    "Studentenjob winkel",
  ])("accepts explicit student role %s", (title) =>
    expect(isStudentEmployment({ title })).toBe(true));
  it("accepts explicit contract evidence even when a title does not mention students", () =>
    expect(
      isStudentEmployment({ title: "Customer care", jobType: "student_job" }),
    ).toBe(true));
  it("accepts a Student contract without adding qualifications from the description", () =>
    expect(
      isStudentEmployment({ title: "Customer care", jobType: "Student" }),
    ).toBe(true));
  it.each([
    "Graduate developer",
    "Student services manager",
    "Student support officer",
    "Student internship",
    "Stagiair marketing",
    "Full-time engineer",
  ])("rejects non-student employment %s", (title) =>
    expect(isStudentEmployment({ title })).toBe(false));
});
