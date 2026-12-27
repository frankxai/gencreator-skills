---
name: outlier-research
description: "Finds the posts that beat their own account's normal result and turns them into a reason sheet for your own videos. Use when someone wants to know which reels, shorts or posts did unusually well in their field, wants to study comparable accounts or competitors before planning content, has a list or export of posts with view counts to compare, or asks why a post took off. Compares each post with the 10 to 20 posts before it on the same account. Not for writing the caption or script itself, and not for measuring your own weekly results."
---

# Outlier research

A post with 50,000 views says little on its own. On an account that usually gets 2,000 it is worth
an hour of your time. On one that usually gets 80,000 it is not. This skill finds the first kind,
then helps you say in one sentence what the post did.

Take the mechanism. Never take the wording, the footage, the music or the exact idea.

## Before you collect anything

Say this to the user in plain words, once:

- Meta's terms forbid automated collection from Instagram and Facebook without its permission. A
  scraper, including Apify's, does not give that permission. The account owner carries the risk.
- Reading posts by hand and writing the numbers down needs no tool. For 20 to 30 accounts it takes
  a person about an afternoon, and it is the default here.

Never start a scraper, open an account or make a paid call without a clear yes to that exact call.
Before asking, name the tool, the number of posts, the current price from its own page and the
risk above. A yes to one run is not a yes to the next. See `references/getting-numbers.md`.

## Step 1: choose 20 to 30 comparable accounts

Ask for the business, the region, the language and what a good customer looks like. Then choose:

- Same trade and same kind of customer first. Then nearby trades with the same kind of footage.
- Similar size. An account with a hundred times the followers plays another game.
- At least 11 posts in one format, so there is something to compare with. More is better.
- A mix of regions, so you see what the trade does and not only the neighbour.
- No accounts that mostly run paid ads. Bought views look like outliers.

Show the list with a reason per account and let the user strike names before you go on.

## Step 2: get the numbers

Fill a table with `url, account, platform, format, posted_at, read_at, views`. Take posts in a row,
not only the good ones: the ordinary posts are the measuring stick. For each account take the last
30 or so posts of one format. Leave a number empty when it is not shown. Never estimate it.

## Step 3: score

```
node "scripts/outliers.mjs" score posts.csv --out scored.json
```

The path is relative to this skill's folder. Formats, options and exit codes are in
`references/formats.md`. The script needs only Node and uses no network.

Tell the user what was left out: rows that could not be read, posts younger than three days, and
posts with fewer than ten earlier ones. Do not fill the gaps.

## Step 4: watch the posts

Make the sheet, then open each post on it and watch it twice, once without sound.

```
node "scripts/outliers.mjs" sheet scored.json --out reason-sheet.md
```

In `scored.json` fill in only what you saw: `first_line` (spoken or on screen), `first_frame`,
`length_s`. If you cannot open a post, leave them `null` and ask the user to watch it. Do not
describe a video from its caption.

## Step 5: write the mechanism in one sentence

Say what the post does to the viewer and in what order. Start with `Reading: `, because it is an
interpretation and not a measurement.

- Good: `Reading: the finished room comes first, so the viewer stays to see how bad it was before.`
- Too vague: `Reading: great hook and good energy.`
- A copy: `Reading: it says "nobody tells you this about old roofs".`

Before you trust a mechanism, look for something dull that explains the number: a paid boost, a
famous guest, a giveaway, a news event, a repost by a large account. Write that down instead.
Prefer a mechanism you see on three accounts to a striking one you see once.

```
node "scripts/outliers.mjs" check scored.json
```

`check` refuses a mechanism that is longer than one sentence or repeats the first line.

Then write the sheet again, so that it holds what you filled in:

```
node "scripts/outliers.mjs" sheet scored.json --out reason-sheet.md --overwrite
```

## Step 6: hand over

For each mechanism worth using, name one job of the user's own, the footage they already have, and
the one fact that must be true. If there is no such job, say so and drop it.

Say plainly what the sheet does not show: a high score means the post beat its own account's
normal result. It does not prove why, and it does not promise the same for someone else.
