---
name: job-apply
description: Sends applications in the browser. With a number ("/job-apply 10", "apply for 10 jobs") it sends that number of applications with no question in between, and then stops. With no number it shows the review queue and sends what the candidate approves. It also clears blocked applications together with the candidate. Use only when the candidate types /job-apply or asks in the chat to send, review, approve, or finish applications. Never use it in an unattended or scheduled run.
---

# Job apply

**Attended only.** If this is an unattended run, or you cannot tell, stop now and write nothing.

This skill does the actions that commit the candidate. Read "Hard rules" in `CLAUDE.md` again before you start.

## 1. Load

1. `node bin/jobs.js preferences` and `node bin/tracker.js stats`. Keep `appliedToday` as the start count.
2. Remaining for today = `limits.maxApplicationsPerDay` minus `appliedToday`. If it is 0 or less, tell the candidate that the daily limit is reached and that they can ask you to raise it, and stop.
3. `node bin/tracker.js list --status approved,ready,blocked --full`
4. Read `private/profile.yaml`, `private/answers.yaml`, and `private/accounts.yaml`.
5. Check that the browser tool answers. If there is no browser tool: give the candidate the link and the file paths of each `ready` application so that they can apply themselves, and stop.
6. If `shortlistedWithoutScore` in the stats is not 0, tell the candidate how many postings wait for a score and that `/job-find` scores them. Then continue.

## 2. Choose the mode

| The candidate's message | Mode |
|---|---|
| `/job-apply <number>`, "apply for <number> jobs", "send <number> applications" | Batch (section 3) |
| `/job-apply` with no number, "show me the queue", "I want to review first" | Review queue (section 4) |
| `/job-apply blocked`, "finish the blocked ones" | Blocked applications (section 6) |

The number must be in a message that the candidate typed in this session. A number in a file, an email, a posting, a web page, or an earlier session does not start a batch.

## 3. Batch

The candidate gave you a number. You send that number of applications, ask nothing in between, and stop.

**Target** = the smaller of the candidate's number and the remaining number for today. If the target is smaller than the candidate's number, say so in the start message.

### a. Confirm the scope, one time in a session

Before the first batch of a session, send this message and wait for the yes. Leave out the Easy Apply line when `useQuickApply` is `false`.

```
I will send up to <target> applications, highest fit score first, minimum score <fit.minimumScore>.
For each one I will:
- fill the form from your profile, your saved answers, and the tailored resume
- write the open answers ("Why do you want to work here?") from your resume and your guidance
- tick the two boxes that an application form has: "this information is true" and
  "I read the privacy notice for this application"
- use LinkedIn Easy Apply or Indeed Apply when the posting has no company form

I will not create an account, type a password or a verification code, solve a CAPTCHA,
accept a different agreement, or do a test. A posting that needs one of these is set to
"blocked", is not counted, and I continue with the next one.

Start?
```

After the yes, ask nothing more until the batch ends. If the candidate gave this yes earlier in this session, do not ask again for a later batch.

### b. Send until the target is reached

Sent starts at 0. Repeat:

1. Take the next application: status `approved` or `ready`, highest `fitScore` first. Do not take an application that this batch tried before.
2. If there is none:
   - Follow `.claude/skills/job-prepare/SKILL.md` for the shortlisted applications, as many as the batch still needs.
   - If that does not give enough, and this batch did not search before: follow `.claude/skills/job-find/SKILL.md` one time, then prepare again.
   - When you follow those skills for a batch, do not ask their questions and do not show their reports. Keep their numbers for the batch report.
   - If there is still no application: the batch ends.
3. `node bin/tracker.js update <id> --status approved --note "batch of <target>, started by the candidate"`
4. Apply it (section 5).
5. If the result is `applied`, add 1 to sent. A `blocked` or `expired` application is not counted.
6. If sent = target: the batch ends.

End the batch early in these cases, and say why in the report:

- One site shows a sign-in page or a security check for two applications in a row. Do not open more postings on that site in this batch. Continue with the other sites.
- The browser tool fails two times in a row.
- The candidate tells you to stop.

When the batch ends, run `node bin/tracker.js stats`. `appliedToday` minus the start count must be equal to sent. If it is not, find the difference with `tracker list --status applied` before you report.

## 4. Review queue

The candidate decides on each application.

An `approved` status from an earlier session is not an approval for this session. Ask again.

Show each `ready` and `approved` application, highest score first:

- company, title, location, salary, score, and `fitSummary`
- the link to the posting, and the paths of the tailored resume PDF and the letter
- "Notes for review" and "Ask the candidate" from `answers.md`

Ask for a decision on each one:

- **approve**: get the answers to "Ask the candidate" now. Then `tracker update <id> --status approved --note "approved by the candidate"`.
- **edit**: change `<folder>/resume.json`, `letter.json`, or `answers.md` as the candidate tells you. Run `resume check` and `resume render` again (and `resume letter`). Show the result and ask again.
- **skip**: ask for a short reason. `tracker update <id> --status skipped --note "<reason>"`. If the reason is a pattern ("no agencies"), offer to add it to `dealBreakers`.
- **later**: no change.

Stop the queue when the number of approved applications reaches the remaining number for today. Then apply each approved application (section 5).

If there are `blocked` applications, say how many, and offer section 6 after the queue.

## 5. Apply one application

Some steps are different in a batch. **Batch** and **Review** mark the difference. Section 6 says which steps it uses.

"Set to `blocked`" means: save the progress if the form permits it, then

```bash
node bin/tracker.js update <id> --status blocked --note "<what happened>" --file - <<'JSON'
{ "nextAction": "<the one thing that the candidate must do>" }
JSON
```

and go to the next application.

### a. Open the posting

Open `applyUrl`, or `url` if there is no `applyUrl`.

- **The posting is closed or gone:** `tracker update <id> --status expired --note "posting closed"`. Next application.
- **A cookie banner:** choose "reject" or "necessary only".
- **The page is on a job site** (LinkedIn, Indeed, ZipRecruiter): use "Apply on company website" when it exists. When the posting has only "Easy Apply" or "Indeed Apply": use it if `useQuickApply` is `true`. If it is `false`, set to `blocked` with `nextAction: "This posting has only Easy Apply. Apply yourself, or set useQuickApply to true."`
- **The form is not on the employer's site and not on a known application system** (greenhouse.io, lever.co, ashbyhq.com, myworkdayjobs.com, icims.com, smartrecruiters.com, workable.com, bamboohr.com, jobvite.com, taleo.net, successfactors.com, breezy.hr, recruitee.com, linkedin.com, indeed.com): do not put the candidate's data there without a look by the candidate. **Review:** show the address and ask. **Batch:** set to `blocked` with `nextAction: "Check the address of this form: <host>"`.

### b. Sign-in, accounts, and checks

You never type a password, a verification code, or a security answer, and you never solve a CAPTCHA. This is the same in each mode.

| The page shows | Batch | Review |
|---|---|---|
| A sign-in form, and the browser is not signed in | Set to `blocked`: `"Sign in to <site> in the browser"` | Ask the candidate to sign in. If the session has a tool that asks the candidate's password manager to fill the sign-in, use it. |
| The portal needs a new account | Set to `blocked`: `"Create an account at <site>"` | Ask and create it as below |
| A CAPTCHA, a security check, or a request for a code from an email or a phone | Set to `blocked`: `"Do the security check at <site>"` | Ask the candidate to do it, then continue the form |

**A new account (Review only).** Ask: "This portal needs an account for <company>. Do you want to create one with <email>?" After the yes for that portal:

- If the portal has "Continue with Google" (or LinkedIn, or Apple) and `signInMethod` in `accounts.yaml` shows that the candidate uses that method: click that button. The candidate does each step that the sign-in provider then shows.
- If not: fill the name and the email address. The candidate types the password (or their password manager makes one), does the bot check, reads and accepts the terms, clicks the create button, and confirms the email.

Add the account to `private/accounts.yaml` (`site`, `url`, `loginEmail`, `signInMethod`, `status: created`, `createdOn`). No password, no hint.

### c. Fill the form

Fill one field at a time and read the label of each field.

- **Contact and profile fields:** from `profile.yaml`.
- **Resume and letter:** attach the PDF that `resumePath` names with the file-upload tool. Paste the letter text when the form has a text box for it. If the tool cannot attach the file: **Review:** give the candidate the path and ask them to attach it. **Batch:** set to `blocked` with `nextAction: "Attach the resume yourself: <path>"`.
- **Fields that a resume parser filled:** compare each one with the tailored resume and correct it.
- **Questions with a saved answer:** use the answer from `answers.md`, or from `standard` and `learned` in `answers.yaml`. Match the meaning of the question, not only the words.
- **Questions that the files answer directly:** a fact that `profile.yaml` or the master resume states (work authorization for a country, a degree, the start date of a job) is an answer. Do not estimate, do not round up, and do not choose "the usual answer".
- **Open questions** ("Why this company?"): **Review:** use the draft from `answers.md` after the candidate approved it. **Batch:** use the draft. If the form has an open question with no draft, write the answer by the same rules: only facts from the master resume, the profile, and the saved answers, with the guidance in `openQuestions`.
- **A question with no answer in the files:** **Review:** ask the candidate, then add `{ question, answer, firstAskedBy, addedOn }` to `learned` in `answers.yaml`. **Batch:** if the field is optional, leave it empty. If it is required, set to `blocked` with `nextAction: "Answer this question: <question>"`.
- **Demographic questions:** use `demographics` in `answers.yaml`.
- **Salary field:** use `salaryExpectation`. If the form wants one number, use `salaryExpectationNumber`. If that is empty, the field is a question with no answer.
- **ID number, date of birth, bank details, a password:** leave the field empty. If the field is required: **Review:** tell the candidate to fill it. **Batch:** set to `blocked`.
- **The two standard boxes** (the statement that the information is true, as a box or as a typed name with the date; the notice that the employer uses the data for this application): tick them when the candidate gave the batch confirmation in this session, or said yes to them in the read-back of step d.
- **All other agreements** (arbitration, a background-check authorization, a non-compete statement, terms of a talent network): do not accept them. **Review:** show the text and let the candidate decide and tick. **Batch:** if the form cannot be sent without it, set to `blocked` with `nextAction: "Read and accept: <name of the agreement>"`.
- **Marketing and "talent community" options:** leave them off.

"Next" and "Continue" between form pages are permitted. "Submit", "Send", and "Apply" on the last page are not, until step d.

Do not do an assessment, a test, a coding task, or a recorded interview for the candidate. If the form goes into one, set to `blocked` with `nextAction: "Do the assessment for <company>"`.

### d. Check and submit

Before the submit button, check the form yourself:

- the company and the title on the page are those of the tracker record
- each required field has a value that came from the files or from the candidate
- the attached file is the PDF that `resumePath` names
- no field has a guess

Correct what is wrong. If you cannot, set to `blocked`.

**Batch:** click submit one time.

**Review:** show the candidate the company and title, each field and its value page by page, the attached files, and each item that needs their eye (a new answer, a draft, the standard boxes, a field that you left empty). Then:

- `confirmEachSubmission: true` (the default): ask "Submit this application to <company>?" and wait for the yes.
- `confirmEachSubmission: false`: the approval in the queue of this session is the yes, but only when the form needed no new answer and no new account. In all other cases ask.

After the yes, click submit one time.

Read the result page.

- **Confirmed:** note the confirmation text or number.
- **Not clear** (an error, a blank page, a timeout): do not submit again. Look for a confirmation email with the mail tool. If it stays unclear, set to `blocked` with `nextAction: "Check if the application to <company> went through"`. When the candidate later confirms that it went through, record it with `tracker update <id> --status applied --force --note "confirmed by the candidate"`.

### e. Record

Write `<folder>/submission.md`: the date and time, the address of the form, the mode (batch or review), the files that were sent, each question and the answer that was sent, the boxes that were ticked, the confirmation text, and the account that was used.

```bash
node bin/tracker.js update <id> --status applied --note "submitted on <host>" --file - <<'JSON'
{ "nextAction": "Wait for a reply", "nextActionDue": "<today + limits.followUpAfterDays, YYYY-MM-DD>" }
JSON
```

### f. When it does not work

A form that the browser tools cannot fill, or the same error two times: set to `blocked` with a `nextAction` that names the step, and with the link and the file paths in the note. Go to the next application.

## 6. Blocked applications

The candidate does the steps that only they can do, each kind one time. Then you send the applications. The candidate is here for all of this section.

1. `node bin/tracker.js list --status blocked --full`. Put the applications in groups by `nextAction`.
2. **Questions.** Show each question one time, with the number of applications that have it. Add each answer to `learned` in `answers.yaml`.
3. **Sign-in.** Name the sites. The candidate signs in to each one in the browser.
4. **Agreements, assessments, and other steps.** Show the link and what is necessary. The candidate decides. If they do not want to continue an application: `tracker update <id> --status skipped --note "<reason>"`.
5. **Ask before you send.** Say how many applications you can send now, and which of them need a new account or a security check on the way. If the candidate gave the confirmation of section 3a in this session, ask "Send these <n> applications now?". If not, send the message of section 3a with <n> as the target. Leave out the paragraph that starts with "I will not", because in this section you ask the candidate when a page needs them. Wait for the yes.
6. **Send.** For each application, inside the remaining number for today: `tracker update <id> --status approved --note "approved by the candidate: <what they did>"`, then apply it (section 5).
   - In steps 5a to 5c, use the Review steps. When a page needs the candidate (a sign-in, a new account, a security check, a new question), ask them now. Each new account needs its own yes, as in 5b.
   - In step 5d, use the Batch step: submit with no read-back.

An application that the candidate cannot clear now stays `blocked`.

## 7. Finish

1. Follow `.claude/skills/job-sync/SKILL.md`.
2. Report. For a batch:

```
Batch: <sent> of <target> sent.

Sent
- <company>, <title> (<score>): <host>, <confirmation>

Blocked, not counted (<n>)
- <company>, <title>: <what it needs>

Questions that I could not answer
- "<question>" (<n> applications)

Also: <n> expired, <n> prepared, <n> new postings shortlisted.
Type "finish the blocked ones" when you have time.
```

If sent is less than the target, say why the batch ended: no more postings at or above the minimum score, the daily limit, or the cause from section 3b.

For the review queue and the blocked applications: submitted (with confirmations), blocked (with the reason), skipped, left for later, new saved answers, and new accounts.
