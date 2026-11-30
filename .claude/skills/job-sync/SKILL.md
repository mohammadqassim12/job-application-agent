---
name: job-sync
description: Copies the tracker to the candidate's Google Sheet (the Applications tab and the Accounts tab), or writes a CSV file when there is no Sheets connector. Use when the candidate types /job-sync or asks to update or rewrite the sheet, and at the end of each run that changed the tracker.
---

# Job sync

Works attended and unattended. The tracker is the source of truth. The sheet is a copy. Data goes from the tracker to the sheet, never back.

Row 1 of the `Applications` tab is the header. Row `n + 1` holds the application number `n` of the tracker. Columns A to S belong to the agent. Column T, "My notes", belongs to the candidate: never write to it, except its header.

## 1. Where to write

Read `sheet` in `private/state.yaml`.

If `sheet.spreadsheetId` is empty, or there is no Sheets tool: run `node bin/tracker.js export-csv`, report the path of the file, and stop.

## 2. Read column A

Read the range `'<applicationsTab>'!A1:A` of the spreadsheet.

- **No values** (a new sheet): this is a full rewrite. Go to step 4 with `--all`.
- **A1 is `ID`:** go to step 3.
- **A1 is something else:** this tab holds other data. Write nothing. Report it. **Attended:** ask the candidate if this is the correct sheet and tab.

## 3. Check the row order

Give the values below the header to the check, as the tool returned them (a list of rows, or a list of ids):

```bash
node bin/tracker.js sheet-check --file - <<'JSON'
[["acme-backend-engineer-1a2b3c"], ["globex-data-analyst-4d5e6f"]]
JSON
```

- `isAligned: true`: go to step 4.
- `isAligned: false`: someone sorted, moved, or deleted rows. Write nothing to this tab.
  - **Attended:** tell the candidate which row is wrong, and offer "rewrite the sheet from the tracker". Warn them: column "My notes" is not moved with the rows, so their notes can end up next to the wrong application. After their yes, go to step 4 with `--all`, and clear the agent's columns (A to S) in the rows below the last application.
  - **Unattended:** put "The sheet rows are out of order (row <n>). Open Claude and ask to rewrite the sheet from the tracker." in the report, send it as a `needsAction` notification, and go to step 5.

## 4. Write the Applications tab

1. `node bin/tracker.js sheet-updates --sheet "<applicationsTab>"`, with `--all` for a full rewrite. It gives `updates` (a list of `{ range, values }`), `rowCount`, and `syncToken`.
2. If `updates` is empty, there is nothing to write. Go to step 5.
3. Write each update to its range with the Sheets tool. Write the values exactly as given. Do not change a value, and do not turn a value into a formula. The script already marks text that starts like a formula, so that the sheet shows it as text.
4. If every write worked: `node bin/tracker.js sheet-synced --token <syncToken>`. Use the token exactly as `sheet-updates` gave it.
5. If a write failed: do not run `sheet-synced`. Report the range and the message. The next sync sends the same rows again.

## 5. Write the Accounts tab

Read `private/accounts.yaml`. Write the full tab `'<accountsTab>'` from cell A1:

- Header: `Site`, `URL`, `Login email`, `Sign-in method`, `Status`, `Created on`, `Notes`
- One row for each account, in file order.
- Clear the rows below the last account, if the tab had more rows before.

This tab never holds a password, a code, or a hint. If a `notes` field contains something that looks like one, do not write that row; tell the candidate to remove it from the file.

If the `Accounts` tab does not exist and the tool cannot create it, skip this step and say so.

## 6. Report

One or two lines: rows written, full rewrite or not, the link in `sheet.url`, and each problem. In the daily run, this is one line of the summary.
