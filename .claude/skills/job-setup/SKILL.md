---
name: job-setup
description: First-time setup of the job application agent, one step at a time. Checks the tools, imports the resume, records the profile, preferences, answers, and job-site accounts, connects the Google Sheet, does a first search, and sets the schedule. Use when the candidate types /job-setup, or asks to set up, continue, or do a setup step again.
---

# Job setup

Attended only. If this is an unattended run, stop.

Read `CLAUDE.md` first. Its hard rules apply to each step.

## How to run the setup

- If `private/state.yaml` does not exist, start at step 1.
- Read `setup.completedSteps` in `private/state.yaml`. Start at the first step below whose name is not in the list. If the candidate names a step, do that step again.
- Do one step at a time. Ask a small group of questions, wait for the answers, write the file, and show the candidate what you wrote.
- Find the answer before you ask. If the resume gives it, show it and ask "Is this correct?".
- Edit the YAML files in `private/` directly. Keep their comments.
- At the end of each step, add the step name to `setup.completedSteps`.
- The candidate can stop at any time. Tell them that `/job-setup` continues from the same place.

## 1. `preflight`

1. Run `node --version`. It must be 20 or later. If it is not, ask the candidate to install Node.js from nodejs.org, and stop.
2. If `node_modules/` does not exist, run `npm install`.
3. Run `npm run setup:files`. It creates `private/` and keeps files that exist.
4. Tell the candidate in a few lines what will happen: what you do (find, score, tailor, fill forms, watch the mailbox, keep the sheet), what you do not do (the list "What Claude does not do" in `README.md`), and what to have ready (resume file, profile links, a blank Google Sheet).

## 2. `access`

For each row of the "Tools" table in `CLAUDE.md`, find the tool (search the on-demand tools too) and prove that it works with one harmless read.

- **Mailbox.** Search for one recent thread. Then ask: "Which address is this mailbox? Is it the one that you use for your job search?" If an employer manages the mailbox, recommend a personal mailbox and say why: the employer can read it, and replies from other employers will arrive there. The candidate decides. Write the confirmed address to `inbox.address`.
- **Job search.** Do one search with a common job title and no personal data.
- **Browser.** Check that the browser tool answers. Tell the candidate: "Sign in to LinkedIn, Indeed, and your other job sites in this browser one time, and stay signed in. I use the pages where you are signed in. I cannot type a password or a verification code, and I cannot solve a CAPTCHA: you do those steps, or your password manager fills them. When you stay signed in and use a password manager, these steps are rare."
- **Schedule, notification, calendar.** Check that the tool exists. Do not create anything in this step.
- **Tracker sheet.** Check that the tool exists. Step 8 does the read.

Show a table: purpose, found or missing, and what you do without it. For a missing connector, tell the candidate where to switch it on (the connector settings of the Claude app) and continue. Do not install or authorize a connector yourself.

Write the result to `access` in `private/state.yaml`.

## 3. `resume`

1. Ask for the candidate's resume file (PDF or Word). Copy it to `private/resumes/` and read it.
2. If the candidate wants their LinkedIn details included, ask them to open their own LinkedIn profile and use "More > Save to PDF", then give you that file. Do not read the profile pages of other people.
3. Write `private/resume.json` in JSON Resume format: `basics` (name, label, email, phone, url, summary, location, profiles), `work`, `education`, `skills`, `certificates`, `languages`, `projects`. Copy the facts as they are written. Dates are `YYYY-MM` or `YYYY`. A job with no end date is the present job. Do not improve, add, or guess.
4. Run `node bin/resume.js validate` and correct each error.
5. Run `node bin/resume.js render --file private/resume.json --out-dir private/resumes`. If the error is `chrome_not_found`, ask the candidate to install Google Chrome.
6. Ask the candidate to open the PDF and check each fact: titles, employers, dates, numbers, skills.
7. Ask: "Is there a skill, a tool, a result, or a number that is true and is not in this resume?" Add what they give you. Tell them why: each tailored resume can use only what the master resume contains.

## 4. `profile`

Fill `private/profile.yaml`. Take the name, email, phone, city, and links from the resume and ask the candidate to confirm them. Then ask for the rest:

- the email address and phone number for applications
- country, region, city, postal code, time zone (street address only if they want forms to have it)
- for each country where they look for work: authorized or not, sponsorship needed or not
- notice period, earliest start date, relocation, travel
- current employer, and whether a new employer may contact it

Do not ask for a date of birth, an ID number, or a password. If the candidate offers one, do not write it down.

Add the current employer to `companies.blocklist` in `private/preferences.yaml`.

## 5. `preferences`

Fill `private/preferences.yaml` with the candidate. Suggest values from the resume, then ask.

1. **Titles.** `roles.titlesInclude` holds short phrases that a wanted title contains ("backend engineer", "data analyst"). Short phrases match more titles. `roles.titlesExclude` holds words that reject a title ("intern", "director").
2. **Seniority and summary.** `roles.summary` is two to four sentences in the candidate's own words about the work they want. The fit score uses it.
3. **Locations.** `locations.accept` phrases, `remoteOk`, `remoteRegions`.
4. **Compensation.** Currency and `minimumAnnual` (0 = no minimum).
5. **Deal-breakers and nice-to-haves.** One condition for each line, in plain words.
6. **Companies.** More names for `companies.blocklist`.
7. **Limits.** Explain each default in `limits` and `fit.minimumScore`. Recommend that they keep the defaults for the first two weeks.
8. **Resume.** `paperSize` (letter for the US and Canada, a4 for other countries), `maxPages`, `coverLetter`.
9. **Notifications.** Which events in `notifications.notifyOn`.
10. **Submission.** Explain the two ways to send. Batch: the candidate types `/job-apply 10` or "apply for 10 jobs", and you send 10 applications with no question in between and stop. Review queue: the candidate types `/job-apply` and approves each application first. `confirmEachSubmission` is for the review queue only; recommend `true`. Then ask about `useQuickApply`: "Some postings on LinkedIn and Indeed have only an 'Easy Apply' button and no company form. Do you want me to use that button? It sends the application from your account on that site. Those sites do not permit automated tools, and they can restrict an account that uses them." Write `true` only after a yes.
11. **Sources.** Set `indeedConnector` and `zipRecruiterConnector` to what step 2 found.

Run `node bin/jobs.js preferences` and correct each error.

## 6. `answers`

Fill `private/answers.yaml`.

1. `standard`: ask each question. Take the notice period from the profile. `salaryExpectationNumber` is one number for a form that does not accept a range. Tell the candidate: a batch sets an application aside when a form asks a required question that this file does not answer, so more answers here mean fewer applications that wait for them.
2. `openQuestions`: ask for a short guidance line for each topic (length, tone, what to mention).
3. `demographics`: say that the default is "Decline to self-identify" and that the choice is theirs. Change a value only if they tell you to.

## 7. `accounts`

For LinkedIn, Indeed, and each other job site that the candidate names, ask: "Do you have an account? Which email address does it use? How do you sign in?" Then write `private/accounts.yaml`:

- **Has an account:** `status: existing`, `loginEmail`, `signInMethod`. The candidate signs in to the site in the browser themselves.
- **No account and does not want one:** `status: notWanted`.
- **No account and wants one:** ask "Do you want to create a <site> account now with <email>?" After a clear yes for that site:
  1. Open the site's sign-up page in the browser.
  2. Fill the name and the email address. Nothing else.
  3. The candidate types the password (or their password manager makes one), solves the bot check, reads and accepts the terms, clicks the create button, and confirms the email.
  4. Write `status: created`, `createdOn` (today), `loginEmail`, `signInMethod`.

Never write a password, a hint, or a recovery answer in any file. Recommend a password manager.

**LinkedIn profile check (optional).** If the candidate has a LinkedIn account, ask: "Do you want me to compare your LinkedIn profile with your master resume?" After a yes:

1. Open the candidate's own profile in the browser where they are signed in. If the page shows a sign-in form, ask them to sign in.
2. Read the profile and list the differences from `private/resume.json`: headline, about text, jobs, dates, education, skills, and items that are missing.
3. For each difference, ask what the candidate wants. Change the profile only for the items that got a yes, one item at a time, and only with facts from the master resume. If the profile is correct and the master resume is wrong, correct the master resume instead.
4. Do not change a visibility setting ("Open to work", who can see the profile) unless the candidate asks for it.

Tell the candidate: company application portals (Workday, iCIMS, Taleo) need one account for each employer. Those accounts are made the same way during `/job-apply`, and are added to this file.

## 8. `sheet`

1. If step 2 found no Sheets tool, tell the candidate that the tracker will be a CSV file (`private/tracker.csv`), and go to step 9.
2. Ask the candidate to open `sheets.new` in their browser, name the file, rename the first tab to `Applications`, add a second tab named `Accounts`, and paste the link in the chat. Tell them to keep the sheet private and not share it by link.
3. Take the spreadsheet id from the link: the text between `/d/` and the next `/`. Write `sheet.spreadsheetId` and `sheet.url`.
4. Follow `.claude/skills/job-sync/SKILL.md`. On an empty sheet it writes the header row.
5. Tell the candidate: the column "My notes" is theirs; they must not sort, move, or delete rows; a filter view (Data > Create filter view) is the safe way to sort; "View > Freeze > 1 row" keeps the header in view.

## 9. `sources`

1. **Company watchlist.** Ask for 5 to 20 companies where the candidate wants to work. For each, run `node bin/jobs.js probe "<company name>"`. Add each board that is found to `sources.companyBoards` as `{ ats, board, company }`. List the companies with no public board; alerts and the connectors cover those.
2. **Job-alert emails.** Tell the candidate how to make alerts themselves: on LinkedIn, Indeed, and their other job sites, save a search for their titles and locations, and switch on the daily email alert to `inbox.address`. You read those emails. You do not make the alerts.
3. **Search pages (optional).** Links to saved-search pages go in `sources.searchPages`. They are opened only in an attended `/job-find`.
4. **LinkedIn search (optional).** Ask, and wait for the answer: "I can search LinkedIn jobs in the browser where you are signed in. I only read the results: no messages, no connection requests, no saves. I do this only when you are here, with a small number of searches. You must know one thing: LinkedIn's user agreement does not permit automated tools, and LinkedIn can restrict an account that uses them. The job-alert emails have no such risk. Do you want the LinkedIn search?" After a yes: set `sources.linkedinSearch.enabled: true`, open `https://www.linkedin.com/jobs/`, and if the page shows a sign-in form, ask the candidate to sign in.
5. Run `node bin/jobs.js preferences` again.

## 10. `firstSearch`

1. Follow `.claude/skills/job-find/SKILL.md` with the candidate.
2. Show the shortlist and some dismissed postings with their reasons. Ask: "Which of these are wrong?" Tune `titlesInclude`, `titlesExclude`, `dealBreakers`, `locations`, and `fit.minimumScore` from the answers.
3. Follow `.claude/skills/job-prepare/SKILL.md` for one application. Show the tailored resume next to the master resume, so that the candidate sees what tailoring changes.
4. Follow `.claude/skills/job-sync/SKILL.md`.

## 11. `schedule`

1. If there is no scheduled-tasks tool, tell the candidate to type `/job-daily` when they want a run, and go to "Finish".
2. Show the two times from `schedule` in `private/preferences.yaml`. Say that the times are local, and that a task starts only while the Claude app is open and the computer is awake. Ask: "Do you want me to create these two scheduled tasks?"
3. After a yes, get the absolute path of the repository with `pwd`, and create two tasks. Put the absolute path in each prompt.

   Daily run, at `schedule.dailyRun`:

   ```
   UNATTENDED RUN. No person is reading this session. Work in the folder <ABSOLUTE_REPO_PATH>. Read <ABSOLUTE_REPO_PATH>/CLAUDE.md and obey it. Then follow <ABSOLUTE_REPO_PATH>/.claude/skills/job-daily/SKILL.md from start to end. Do not submit an application, send a message, sign in, or create an account.
   ```

   Inbox check, at `schedule.inboxCheck`:

   ```
   UNATTENDED RUN. No person is reading this session. Work in the folder <ABSOLUTE_REPO_PATH>. Read <ABSOLUTE_REPO_PATH>/CLAUDE.md and obey it. Then follow <ABSOLUTE_REPO_PATH>/.claude/skills/job-inbox/SKILL.md from start to end, and then <ABSOLUTE_REPO_PATH>/.claude/skills/job-sync/SKILL.md. Do not submit an application, send a message, sign in, or create an account.
   ```

4. Write the task ids to `scheduledTasks` in `private/state.yaml`.
5. Ask the candidate to open each task in the app and to check that its folder is this repository.
6. Tell the candidate about permission prompts (the "Permission prompts" section of `README.md`): a scheduled run waits at a prompt until they answer it in that run. Recommend that they start the first `/job-daily` themselves, and that they are at the computer for the first scheduled run. Do not create or change a permission file, and do not answer a prompt for them.

## Finish

1. Set `setup.isComplete: true`.
2. Give a short summary: what is connected, what is missing, how many applications are shortlisted and ready, when the next run starts.
3. Tell the candidate the three things to remember: type `/job-apply 10` (or "apply for 10 jobs") to send applications, or `/job-apply` to see each one first; ask "what is new?" at any time; and edit `private/preferences.yaml` (or ask you) to change what they look for.
