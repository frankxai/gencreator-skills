---
name: creator-discovery
description: "Finds creators in a field and writes one sourced record per person: what they make, how they work, what is open to reuse, and what could not be confirmed. Looks for people with small audiences and a distinct way of working on purpose. Use when someone asks who to study or learn from in a field, wants a list of makers, artists, teachers or developers with sources, wants lesser-known people instead of the usual names, or needs a creator record before taking one work apart. Not for finding customers, sales leads, sponsors or contact details, not for ranking or scoring people, and not for finding which posts did well (use outlier-research)."
---

# Creator discovery

The well-known names in a field are easy to find and everyone copies them. This skill also looks
for people few have written about yet, and it writes down only what a source shows.

## What it does not do

- It does not scrape a platform that forbids it, and it does not hand that job to another tool.
- It does not collect e-mail addresses, phone numbers, home addresses, birth dates, family or
  health, even when the person has published them. A public page is not a reason to copy it all.
- It does not keep follower, subscriber or view counts. YouTube's rules let a program keep such
  numbers from its API for 30 days at most, and a count says little about how someone works.
- It does not score, rank or compare people. It describes work.
- It does not write to anyone. The user decides whether to get in touch.

If the user asks for one of these, say which line it crosses and offer the record without it.

## Step 1: ask what for

Three questions, skip the ones already answered:

1. Which field, and which part of it? "Animation" is too wide. "Animated maths" can be searched.
2. What do you want to learn from them?
3. Which languages can you read or watch?

If the user is not there to answer, choose the narrowest reading, say what you chose and go on.
Agree on a number. Five good records are more use than thirty thin ones.

## Step 2: look in two directions

Read `references/where-to-look.md` first. It lists which sources allow reading by program, which
only by hand, and which not at all.

- **Established:** talks, prizes, articles, reference lists. Take two or three, then stop.
- **Emerging, on purpose:** at least half of the list. Search for the way of working instead of the
  subject: "how I made", "devlog", "process", the name of an unusual tool. Follow the credits and
  thank-you lists of the established ones. Look at jams, student shows and open calls. Sort by newest,
  never by most popular. Search in the user's other languages too.
- **Stop** after about fifteen searches, or when you have the number you agreed on. Fewer good records
  with a note on what is missing beat a longer search.

Someone is `emerging` when all three hold: at least one finished work is public, you found fewer than
two independent pieces about the person, and you can name something in how they work that would not
fit ten others in the field. Everyone else is `established`. If nothing distinct turns up, leave the
person out instead of padding the note.

## Step 3: write the record

One `creator.v1` record per person, or a JSON list of them. Fields, rules and exit codes are in
`references/record.md`; a finished one is `examples/nicky-case.json`.

- Open the source before you write the fact. A search result is not a page: when that is all you
  have, write `readHow: "search extract"`.
- A source next to every work, process note and collaborator. No source, no fact.
- Pronouns only when the person states them, with a process note that says where. Otherwise `null`,
  and write "they".
- Quote at most 25 words. Say the rest in your own.
- `limits` is never empty: what you could not confirm, what you worked out yourself, what you left
  out and why.
- `openMaterial`: what may be opened or reused, under which licence. "On GitHub" is not a licence.

## Step 4: check

```
node "scripts/creator.mjs" check creators.json
```

The path is relative to this skill's folder. The script needs only Node and uses no network. It
finds missing sources, long quotes, contact data and counts. It can't tell whether a source says
what you claim, so open three of them again at random and compare.

Without Node, go through the rules in `references/record.md` by hand and say that the check was not run.

## Step 5: hand over

Give the user, in this order:

1. The people, one line each, with the reason to study them. Say who is emerging and why you think so.
2. What you could not find or confirm.
3. Two things about fairness: people with a small audience did not ask to be on a list, so ask them
   before publishing a record. And if someone says a fact is wrong, correct it that day and add the
   date, the old text and the new text to `corrections`. If they ask to be taken out, delete the record.

Next steps: **creative-genome** takes one of their works apart. **outlier-research** finds which
posts beat an account's own normal result.
