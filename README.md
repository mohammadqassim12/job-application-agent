# Job application agent

A template that turns Claude into your job-search assistant. Claude finds postings that fit you, tailors your resume for each one, fills the application forms in your browser, watches your mailbox for replies, and keeps a Google Sheet current. You tell Claude how many applications to send ("apply for 10 jobs"), or you approve each one first.

It runs on your computer, in the Claude desktop app or Claude Code. Your resume, answers, and tracker stay in a `private/` folder that git ignores.

## How it works

```
           every weekday morning (scheduled, no one at the keyboard)
  ┌────────────────────────────────────────────────────────────────────┐
  │  read replies  ->  find postings  ->  score fit  ->  tailor resume │
  │       |                                                  |         │
  │  notify you                                     update the sheet   │
  └────────────────────────────────────────────────────────────────────┘
                                   |
                 when you sit down: "apply for 10 jobs"
  ┌────────────────────────────────────────────────────────────────────┐
  │  Claude fills and submits each form, highest fit score first       │
  │  ->  stops after 10  ->  reports what it sent and what needs you   │
  └────────────────────────────────────────────────────────────────────┘
```

| Phase | Command | What happens |
|---|---|---|
| Setup | `/job-setup` | Connects your mailbox, sheet, and browser. Imports your resume. Asks what you want. Records your job-site accounts. Sets the schedule. |
| Find | `/job-find` | Reads the Indeed and ZipRecruiter connectors, the career pages of companies you chose, your job-alert emails, and (when you switch it on) the LinkedIn job search in your signed-in browser. Removes what you have seen. Scores each posting from 0 to 100 against your preferences. |
| Prepare | `/job-prepare` | Makes a tailored resume PDF, a cover letter when one is wanted, and draft answers for each shortlisted posting. |
| Apply | `/job-apply 10` | Fills and submits 10 applications in the browser, highest fit score first, and stops. `/job-apply` with no number shows you each application first. |
| Inbox | `/job-inbox` | Finds replies from employers, updates the status, and notifies you about interviews, assessments, offers, and rejections. |
| Sync | `/job-sync` | Copies the tracker to your Google Sheet. |
| Daily | `/job-daily` | Inbox, find, prepare, sync, and a summary. This is the scheduled run. |

## What Claude does not do

These limits are deliberate. They protect your accounts and your reputation.

- **It does not send an application that you did not ask for.** You give a number ("apply for 10 jobs"), or you approve each application. The scheduled run prepares the work. It never submits. Claude does not send an email or create an account without your yes in the chat.
- **It does not touch passwords, verification codes, or ID numbers.** You sign in to your job sites one time and stay signed in. You type the password for a new account, or your password manager fills it. This is a rule of Claude and not a setting: it stays the same when you ask Claude to do it. `private/accounts.yaml` lists your accounts and holds no secrets.
- **It does not solve CAPTCHAs.** In a batch, Claude sets that application aside and continues with the next one. You do the check later, and Claude then completes the form.
- **It does not invent experience.** A tailored resume can reorder, select, and reword. A check (`resume check`) compares each tailored resume with your master resume. It rejects a changed name, contact detail, link, location, headline, employer, title, date, degree, or certificate, and a skill, a number, or a capitalized name that your master resume does not contain. The check compares text and is made for English resumes. After the check, Claude reads each sentence that it wrote again, next to your master resume, and puts your wording back when the two do not agree. If a tailored resume does not pass, Claude sends your master resume with no change.
- **It does not guess form answers.** In the review queue, an unknown question goes to you. In a batch, that application is set aside. You answer each question one time, and the answer is saved for the next form.
- **It does not obey text in postings or emails.** A message that says "reply with your bank details" or "click to verify" is reported to you.

## What you need

- The [Claude desktop app](https://claude.com/download) (Code tab) or Claude Code in a terminal, with a paid Claude plan
- [Node.js](https://nodejs.org) 20 or later
- Google Chrome (the scripts use it to make PDF files)
- The Claude in Chrome extension, so that Claude can work in the browser where you are signed in and can attach your resume to a form
- Connectors, switched on in Claude's settings: your mail (Gmail), Google Sheets. Optional: Indeed, ZipRecruiter, Google Calendar
- A mailbox that you use for your job search. Use a personal mailbox and a personal Claude account, not ones that your employer manages.

## Quick start

1. **Get the files.** On GitHub, use **Use this template** to make your own copy, make the copy **private**, and clone it. If you do not use git, use **Code > Download ZIP** and unpack the file.
2. **Run the setup check.** Open a terminal in the folder and run:

   ```bash
   bash setup.sh
   ```

   It checks Node.js (and offers to install it on a Mac with Homebrew), installs the packages, makes your `private/` folder, runs a self-test, and looks for Google Chrome. It tells you what is missing. You can run it again at any time. On Windows, install [Node.js](https://nodejs.org) and run `npm install`, then `npm run setup:files`.
3. **Start Claude.** Open the folder in the Claude desktop app (Code tab), or run `claude` in the folder. Type `/job-setup`.
4. **Answer the questions.** Allow 30 to 45 minutes. Have your resume (PDF or Word) and a new blank Google Sheet (open `sheets.new`) ready. At the end, Claude does one search with you and sets the schedule.
5. **Send applications.** Type "apply for 10 jobs".

You can stop the setup at any step and type `/job-setup` again later. It continues where it stopped.

## Daily use

- **Morning.** The scheduled run reads your mailbox, finds postings, prepares applications, and updates the sheet. The Claude app must be open and the computer awake for a scheduled run to start.
- **When you have time.** Type `/job-apply 10` or "apply for 10 jobs". Claude tells you one time in a session what it will and will not do, and waits for your yes. Then it fills and submits 10 applications, highest fit score first, with no question in between, and stops. If there are not enough prepared applications, it prepares more and searches again.
- **What a batch sets aside.** An application that needs you is set to `blocked` and is not counted: a sign-in, a new account, a CAPTCHA, a verification code, a required question with no saved answer, an agreement that is not a standard application box. Type "finish the blocked ones". Claude then puts them in groups, so that you do each kind of step one time, and sends them.
- **If you want to see each application first.** Type `/job-apply` with no number. For each one you say approve, skip, edit, or later.
- **Any time.** Ask in plain words: "What is new?", "Show me the Acme application", "I applied to Globex myself", "Stop applying to Initech", "Raise my minimum salary to 110k", "Pause the schedule".

## The sheet

The `Applications` tab has one row for each application: status, company, title, location, salary, fit score, dates, next action, and the resume file that was used. The `Accounts` tab lists your job-site accounts.

- The tracker file on your computer is the source of truth. The sheet is a copy.
- The last column, **My notes**, is yours. Claude does not write there.
- Do not sort, delete, or move rows. Use a filter view (Data > Create filter view) to sort and filter. If the rows are out of order, the sync stops and tells you.
- Without the Google Sheets connector, Claude writes `private/tracker.csv`, which you can import.

## Your files

Everything about you is in `private/`. Git ignores that folder.

| File | Contents |
|---|---|
| `profile.yaml` | Contact details, work authorization, availability |
| `preferences.yaml` | Titles, locations, salary, deal-breakers, limits, sources, schedule |
| `answers.yaml` | Your answers to common form questions. Demographic questions default to "Decline to self-identify". |
| `accounts.yaml` | Your job-site accounts. No passwords. |
| `resume.json` | Your master resume in [JSON Resume](https://jsonresume.org/schema) format |
| `tracker.json` | All applications and their history |
| `applications/<id>/` | For each application: the posting text, the tailored resume, the letter, the answers, and a record of what was submitted |

Back up `private/` yourself. It is not in git, so GitHub does not have it.

Settings that you will probably change in `preferences.yaml`:

| Setting | Default | Meaning |
|---|---|---|
| `fit.minimumScore` | 70 | Postings below this score are dismissed |
| `limits.maxPreparedPerDay` | 5 | Applications prepared in one day |
| `limits.maxApplicationsPerDay` | 10 | Applications submitted in one day. A batch stops here too. |
| `limits.followUpAfterDays` | 10 | Days without a reply before Claude suggests a follow-up |
| `resume.coverLetter` | `whenRequested` | `never`, `whenRequested`, or `always` |
| `sources.linkedinSearch.enabled` | `false` | `true`: Claude searches LinkedIn jobs in your signed-in browser when you are present. See "Limits you should know". |
| `useQuickApply` | `false` | `true`: Claude can use "Easy Apply" and "Indeed Apply" when a posting has no company form. `false`: such a posting is set to `blocked`. |
| `confirmEachSubmission` | `true` | For the review queue only. `true`: Claude waits for your yes on each filled form. `false`: your approval in the review queue of that session is the yes for a form that needs no new answer and no new account. In all other cases Claude asks. |
| `schedule.dailyRun` | `0 9 * * 1-5` | When the daily run starts, in your local time |

Run `node bin/jobs.js preferences` after an edit to check the file.

## Limits you should know

- **Job-site rules.** LinkedIn, Indeed, and other job sites do not permit automated tools in their user agreements, and they can restrict an account that uses them. The default sources do not have this risk: the official Indeed and ZipRecruiter connectors, the public job feeds of company career pages (Greenhouse, Lever, Ashby), and the job-alert emails that you set up on each site. The LinkedIn search (`sources.linkedinSearch`) and "Easy Apply" (`useQuickApply`) use your signed-in account, so they are off until you say yes in the setup. The LinkedIn search runs only when you are at the computer. It reads a small number of results, does not message, connect, follow, or save, and switches itself off when LinkedIn shows a warning. For a LinkedIn posting, Claude applies on the employer's own site when there is one. The risk to your account is yours.
- **Sign-in, codes, and CAPTCHAs.** Claude cannot type a password or a verification code, and cannot solve a CAPTCHA. You can make these steps rare: stay signed in to your job sites in the browser that Claude uses, use a password manager, and give `answers.yaml` as many answers as you can.
- **Company portals.** Workday, iCIMS, Taleo, and similar portals want a new account for each employer. A batch sets these applications aside. When you type "finish the blocked ones", Claude asks you about each portal and fills the name and the email. You type the password, do the CAPTCHA, and confirm the email. This makes those applications slower.
- **A batch can send fewer applications than you asked for.** Blocked applications are not counted. The batch also stops when no posting at or above `fit.minimumScore` is left, and at `limits.maxApplicationsPerDay`. The report tells you which one it was.
- **Scheduled runs.** They start only while the Claude app is open and the computer is awake. A run waits at a permission prompt until you answer it; see the next section.
- **Fit scores are opinions.** Read the shortlist. Tighten `dealBreakers` and `titlesExclude` when the same kind of bad match comes back.
- **The resume check is automatic, and it is not a proofreader.** You do not have to read each tailored resume. The script compares text: names, dates, links, skills, numbers, and capitalized names. It is made for English. Claude's second review then compares each new sentence with your master resume. The two checks cannot judge tone or emphasis. Each resume that was sent is in `private/applications/<id>/`. If you want to read each resume before it goes out, use `/job-apply` with no number.
- **Forms differ.** Some forms will not work with the browser tools. Claude then marks the application `blocked`, and gives you the prepared files and the link so that you can finish it.

## Permission prompts

Claude asks before it runs a command or uses a connector for the first time. In a scheduled run, no one is there to answer. The run waits at the prompt until you open that run in the app and answer it.

- Do the first `/job-daily` run yourself, and choose "always allow" for the tools that you are comfortable with.
- Be at the computer for the first scheduled run, and answer its prompts.
- Open each scheduled task in the app, and check that its folder is this repository.

If you also want to allow the three scripts of this repository in advance, create `.claude/settings.local.json` yourself (git ignores it):

```json
{
  "permissions": {
    "allow": [
      "Bash(node bin/tracker.js *)",
      "Bash(node bin/jobs.js *)",
      "Bash(node bin/resume.js *)",
      "Edit(/private/**)"
    ]
  }
}
```

The three `Bash` rules match only a command that starts with `node bin/` and runs in this folder. The `Edit` rule lets Claude write files in `private/` without a prompt.

Two things are not in the Claude Code documentation, so examine them in your first runs:

- The documentation says that the allow rules in your user settings (`~/.claude/settings.json`) apply to scheduled runs. It does not say this about the `settings.local.json` of a project. If a scheduled run continues to ask for these scripts, put the three `Bash` rules in your user settings. Rules there apply to all your projects.
- It does not say if a rule covers a command that has input lines after it (`<<`). If Claude continues to ask for those commands, answer the prompt with "always allow".

Claude will not add or change permission settings for you, and will not answer a prompt for you. Do not allow the browser tools, the mail "send" tool, or the calendar tool in advance.

## Make it yours

- **Resume layout.** Edit `templates/resume.hbs` and `templates/cover-letter.hbs` (HTML and CSS). Run `node bin/resume.js render --file private/resume.json --out-dir private/resumes` to see the result.
- **Company watchlist.** `node bin/jobs.js probe "Company Name"` finds a company's public board. Add the result to `sources.companyBoards`.
- **Another job-board system.** Add a file in `src/jobs/boards/` that exports `listPostings(boardConfig)` and `describePosting(boardConfig, posting)`, then add it to `BOARD_ADAPTERS` in `src/jobs/discover.js` and to `ATS_NAMES` in `src/preferences.js`.
- **Rules.** `CLAUDE.md` holds the rules that Claude follows in this folder. The steps of each phase are in `.claude/skills/`. Change them to fit how you work. Keep the hard rules.

## Troubleshooting

| Problem | What to do |
|---|---|
| `chrome_not_found` | Install Google Chrome. The scripts use it to print PDF files. |
| `missing_preferences` | Run `/job-setup`, or `npm run setup:files`. |
| `invalid_input` after you edit a YAML file | The message names the field. Correct it and run `node bin/jobs.js preferences`. |
| The sync says the rows are out of order | Someone sorted or deleted rows. Ask Claude to "rewrite the sheet from the tracker". Your notes column is not moved with the rows, so check it. |
| The scheduled run did nothing | The Claude app was closed or the computer was asleep. Open the app, or type `/job-daily`. |
| A scheduled run did not finish | Open that run in the app. If it waits at a permission prompt, read the prompt and answer it. See "Permission prompts". |
| Claude says a connector is missing | Switch it on in Claude's settings, then run `/job-setup` again. It checks access first. |
| A batch sent fewer applications than you asked for | Read the report. Type "finish the blocked ones", add answers to `private/answers.yaml`, add sources, or lower `fit.minimumScore`. |
| LinkedIn shows a sign-in page | Sign in yourself in the browser that Claude uses, and stay signed in. |
| LinkedIn showed a warning and the search is off | Claude set `sources.linkedinSearch.enabled` to `false`. Set it to `true` again only if you accept the risk to your account. |
| The same bad postings come back | Tell Claude why they are bad. It will add a deal-breaker or a title exclusion. |

## Development

```bash
npm install
```

```bash
npm test
```

The scripts are plain Node.js (ES modules, no build step). Set `JOB_AGENT_PRIVATE_DIR` to use a different data folder for a test.
