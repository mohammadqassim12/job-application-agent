---
name: job-prepare
description: Prepares shortlisted applications. Tailors a copy of the master resume to each posting, checks it two times against the master resume, makes the PDF, writes a cover letter when one is wanted, drafts the form answers, and sets the application to ready. Use when the candidate types /job-prepare or asks to prepare or tailor an application, and as a phase of the daily run.
---

# Job prepare

Works attended and unattended. It writes files and changes the tracker. It sends nothing.

## 1. Choose the work

1. `node bin/tracker.js stats` and `node bin/jobs.js preferences`.
2. Capacity = `limits.maxPreparedPerDay` minus `preparedToday`. If it is 0 or less, report that the limit is reached and stop. If the candidate names an application in an attended session, prepare that one and ignore the capacity. When `/job-apply` follows this skill for a batch, prepare the number that the batch needs, ignore the capacity, ask no question, and keep the report for the batch report.
3. `node bin/tracker.js list --status shortlisted --full`. Remove the applications with `fitScore: null`. Sort by score, highest first. Take as many as the capacity.
4. Read `private/resume.json` (the master resume), `private/profile.yaml`, and `private/answers.yaml`.

Do not prepare an application again when its status is `ready`, unless the candidate asks.

## 2. For each application

`node bin/tracker.js get <id>` gives the record and its `folder`. If one step fails, set the application to `blocked` with a `nextAction` that says what the candidate must do, and go to the next application.

### a. Read the posting

Read `<folder>/job.md`. If the file is missing: `tracker update <id> --status blocked --note "no posting text"` with `nextAction: "Open the posting so that it can be read"`.

List for yourself: the must-have requirements, the preferred ones, the words that the posting uses for the main skills, and each question or document that the posting asks for.

### b. Tailor the resume

Copy the master resume to `<folder>/resume.json` and edit the copy.

You may:

- write `basics.summary` again, 2 or 3 sentences, with facts from the master resume, aimed at this job
- put the most relevant highlights first in each job, and remove highlights that do not help. Keep 3 to 5 for recent jobs, 1 to 3 for old ones.
- write a highlight again with the posting's words for the same thing ("built REST services" -> "built backend APIs"), if it stays true and keeps each number
- change the order of the skill groups and of the skills in a group, and remove skills that do not help
- remove old or unrelated projects

You must not:

- change the name, email, phone, employers, job titles, dates, education, certificates, or languages
- change a link, a profile, or a part of the location. You can remove one.
- rename a skill group
- remove a job from the last 10 years (a gap looks worse than an unrelated job)
- add a skill, a tool, a number, or a result that the master resume does not have. If the posting wants a skill that the candidate possibly has, write it under "Ask the candidate" in `answers.md`.
- add the name of a product, a tool, or a company that the master resume does not have. This includes the name of the employer that you apply to: it goes in the cover letter, not in the resume.
- set `basics.label` to a title that the candidate did not hold. Use the master resume's label or one of the candidate's job titles from `work`, or leave it empty.

### c. Check and make the PDF

1. `node bin/resume.js check --file <folder>/resume.json`. On `fact_violations`, correct the tailored copy and run the check again.
   - `unknownTerm` and `unknownNumber` name a capitalized word or a number in the summary or the highlights that the master resume does not contain. Remove it, or write the sentence again with the words of the master resume.
   - Never edit the master resume to make the check pass. If the fact is true and the master resume does not have it, write it under "Ask the candidate" in `answers.md`. **Attended, and not in a batch:** you can ask now. Add the fact to the master resume only after the candidate's yes, then run the check again.
2. **Second review.** The check compares words and numbers. It cannot find a false sentence that is made only from words and numbers that the master resume has. The candidate does not read each resume before it goes out, so this review is yours. Read the tailored `basics.summary` and each highlight that you wrote again, one sentence at a time, next to the master resume. Put the wording of the master resume back when:
   - no sentence of the master resume says the same thing about the same job
   - the sentence joins facts from two different jobs
   - the sentence makes a result larger, longer, or more sure than the master resume does

   If you changed something, run the check again.
3. `node bin/resume.js render --file <folder>/resume.json`. It gives `pdfFile`, the full path of the PDF. If `isOverPageLimit` is true, remove the weakest highlights and render again.
4. **If the tailored resume does not pass after 3 tries** (the check, the second review, or the page limit): do not block the application. Copy the master resume to `<folder>/resume.json` with no change and render it. Write `Master resume used: <reason>` under "Notes for review" in `answers.md`. The page limit does not apply to the master resume.

### d. Cover letter

Write one when `resume.coverLetter` is `always`, or when it is `whenRequested` and the posting asks for a letter. Write `<folder>/letter.json`:

```json
{
  "recipientLines": ["Hiring Team", "Acme Inc."],
  "greeting": "Dear Hiring Team,",
  "paragraphs": ["...", "...", "..."],
  "closing": "Sincerely,"
}
```

Three short paragraphs, 200 to 300 words in total: why this company and role (one specific fact from the posting), the two or three results from the resume that match the main requirements, and a short close. Plain words. No claim that the resume does not support. Follow the guidance in `openQuestions` in `answers.yaml` when a topic applies.

Then `node bin/resume.js letter --file <folder>/letter.json --resume <folder>/resume.json`.

### e. Answers

Write `<folder>/answers.md` with these sections:

- **Prepared answers.** For each question that the posting or its form is known to ask: the question and the answer from `profile.yaml` or `answers.yaml` (`standard`, `learned`). Copy the saved answer; do not write a new one.
- **Open questions.** A draft for each open question ("Why do you want to work here?"), written for this company from the resume and the guidance in `openQuestions`. Mark each one `DRAFT`.
- **Ask the candidate.** Each thing that you do not know: a question with no saved answer, a skill that the posting wants and the master resume does not show, a salary field when `salaryExpectation` is empty.
- **Notes for review.** What you changed in the resume in two or three lines, and the largest gap between the posting and the candidate.

### f. Record

```bash
node bin/tracker.js update <id> --status ready --note "resume tailored" --file - <<'JSON'
{ "resumePath": "applications/<id>/<Name>-Resume.pdf", "nextAction": "Send with /job-apply" }
JSON
```

`resumePath` is relative to `private/`. Use the file name from `pdfFile` of `resume render`.

## 3. Report

A table: company, title, score, files made, and the number of items under "Ask the candidate". Then the blocked applications with their reasons.

**Attended, and not in a batch:** offer to show a tailored resume. Say that `/job-apply <number>` sends that number of applications, and that `/job-apply` shows each one first.
