# Input, output and exit codes

## Commands

| Command | Does |
|---|---|
| `score <file> [--as csv\|json\|apify] [--read-at 2026-12-24] [--out file] [--overwrite] [--json]` | Reads posts, scores them. The kind of file is recognised unless `--as` says otherwise. |
| `sheet <scored-file> [--min 3] [--limit 20] [--out file] [--overwrite] [--json]` | Writes the reason sheet in Markdown. |
| `check <scored-file> [--json]` | Checks every record against `outlier.v1`. |

| Exit code | Meaning |
|---|---|
| 0 | Done |
| 1 | The file could not be used, or `check` found a problem |
| 2 | The command was typed wrongly |
| 3 | `score` worked, but some rows were not used. They are listed with a reason |

## How the score works

Posts are compared within one account, platform and format. The post itself is left out. The script
takes the 10 to 20 nearest earlier posts that have a number, finds their median, and divides. The
result has one decimal, halves round up.

| Status | When |
|---|---|
| `missing_metric` | The post has no view count. This is checked first |
| `too_new` | Younger than three days when it was read |
| `too_few` | Fewer than ten earlier posts with a number |
| `scored` | Everything else. If the median is 0 the score is `null`, because nothing can be divided by it |

- Two posts at the same moment are not earlier than each other. The same holds for two posts on one
  day when one of them has only a date.
- If one of the two dates has no time, age is counted in calendar days.
- Times without a zone are read as UTC.
- The same post twice counts once, also under `http`, `www`, `/p/` or `/reel/`. The later reading
  wins.

## Input 1: a pasted table

CSV with commas, semicolons or tabs, or a Markdown table. The first row names the columns.

Needed: `url`, `account`, `platform`, `format`, `posted_at`, `views`. Also `read_at`, unless you
give `--read-at`. Optional: `source`, `length_s`, `first_line`, `first_frame`, `mechanism`.
German headings such as `Konto`, `Datum`, `Aufrufe` work too.

Every row needs as many cells as the first row. In a file separated by commas, put `12,345` in
quotation marks. If a number column such as `length_s` follows and is left out, a split number can't
be noticed.

Numbers may look like `12345`, `12.345`, `12,345`, `1.2K` or `3,4 Mio.`. Rounded numbers give a
rounded score. Anything unclear, such as `12.5` or the date `03/04/2026`, is refused and listed.

Example: `examples/posts.csv`.

## Input 2: a JSON list

A list of objects with the same names as above, or an object that holds the list under `posts`,
`items`, `records` or `data`. `value` and `views` both work.

## Input 3: the export of Apify's instagram-reel-scraper

| Export | Becomes |
|---|---|
| `url`, or `shortCode` when there is no `url` | `url` |
| `ownerUsername` | `account` |
| `productType`: `clips`, otherwise `type` | `format`: `reel`, otherwise that type |
| `timestamp` | `posted_at` |
| `videoPlayCount` | `value` |
| `videoDuration` | `length_s` |

The export does not say when it was read, so `--read-at` is needed. `videoViewCount` counts
something else and is never used in its place.

Status of this table, 2026-12-26: apify.com could not be opened from the build session. The names
`videoPlayCount`, `timestamp`, `ownerUsername`, `productType` and `videoDuration` were seen in a
search extract of the [actor's public page](https://apify.com/apify/instagram-reel-scraper). `url`,
`shortCode`, `videoViewCount` and error entries are open: they were seen only on pages of other
actors that copy the format. `examples/apify-made-by-hand.json` was made by hand and is not a real
export. Check one real export before relying on this reader.

## Output

A JSON list of `outlier.v1` records: `schema`, `url`, `account`, `platform`, `format`, `posted_at`,
`read_at`, `source`, `value`, `compared`, `median`, `score`, `status`, `first_line`, `first_frame`,
`length_s`, `mechanism`. Unknown is `null`. With `--json`, the terminal output also holds the rows
that were not used and the notes.
