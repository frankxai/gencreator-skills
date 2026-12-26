---
name: creative-genome
description: "Takes one finished work apart, such as a video, game, essay, song or web page, and records one to three moves someone else could use with their own subject. Evidence is written down before interpretation, other explanations are argued, and rights are stated. Use when someone asks why a work is good, how it is built or what they could learn from it, wants a breakdown of a creator's piece, or wants to borrow a technique without copying. Reads outlier.v1 and gencreator.video-breakdown.v1 files when they exist and works without them. Not for finding which posts did well or scoring them (use outlier-research), not for finding people (use creator-discovery), and not for writing the new piece (use original-script)."
---

# Creative genome

Someone made a thing that works. This skill finds out what it does, step by step, so that another
person can do the same with their own subject. What moves over is the way it is built. The words, the
pictures and the music stay where they are.

## Step 1: get the work itself

Open it and go through it to the end: play it, run it, read it, or watch it once with sound and once
without. A link, a caption or a review is not the work. If you can't open it, say so, and ask the user
for a file, a transcript or a recording. If you only have part, name the part in `notMeasured`.

Use what is there already:

| File | Take from it |
|---|---|
| `outlier.v1` from outlier-research | `result`, copied number for number |
| `gencreator.video-breakdown.v1` | Its observations become evidence. Its hypotheses never do |

`references/record.md` says how each field moves over. Without these files, go on; both are optional.

## Step 2: write evidence, nothing else

Before you explain anything, list what is there. Six to twelve items are usually enough.

- `measured`: you counted or timed it. "The first cut comes at 1.8 s."
- `observed`: you saw or heard it. "Nobody speaks until the title is gone."
- `quoted`: their words, at most 25, in quotation marks.

Each has a source and a place in it: a line, a page, a time. Test each item: could someone who
dislikes the work agree with it? "The opening is gripping" fails. That is not evidence yet.

Look at all six layers, and skip those the work does not have:

| Layer | Look for |
|---|---|
| story | What is open at each point, and when is it closed? |
| picture | What is seen first, what is left out, what comes back? |
| edit | Where are the cuts or page breaks, and what do they interrupt? |
| sound | When does sound start, stop or lead? |
| play | What does the person do, and what do they know when they do it? |
| teaching | What comes first: the example, the rule or the name? |

Look for the creator's own account too: a making-of, a talk, a README, a comment in the code.

## Step 3: name one to three moves

A move is something a person with another subject could do on Monday.

- **Name** it by what happens. "Meet it before it has a name", not "strong hook".
- **does**: what it does to the person watching or playing.
- **how**: steps, without the original subject in them. If a step only makes sense for this work,
  it is a description and not a move.
- **evidence**: the ids it rests on. A move without evidence goes out.
- **support**: `creator states it` only when they state this very move, not a cousin of it.
  `seen in several works` only when you looked at several. Otherwise `seen in one work`.
- **breaks**: when it fails. If you can't say, you don't understand it yet.

Found five? Keep the three that explain most and drop the rest.

## Step 4: argue against yourself

Write at least one other explanation for the same facts in `against`. Start with the dull ones: the
subject was already popular, the creator was known, it was promoted, the drawings did the work.

Then write `reading`: one sentence that starts with `Reading: `. It is your interpretation. No
number makes it a fact.

## Step 5: the result, only if it is measured

This skill does not score. With an `outlier.v1` record, copy `value`, `median`, `score` and
`compared` unchanged. Without one, set `status` to `not_measured` and leave the numbers `null`. If the
user wants to know how the work did, hand over to **outlier-research** and come back with its file.
A high score says the work beat its account's normal result. It does not say that your move was why.

## Step 6: rights

Read the licence on the work, then look inside: music, fonts, footage and sounds often have their
own. `mayUse` says what the licence allows. `mayNotUse` says what stays. With no licence, nothing but
the way it is built may be used. This is not legal advice; say so when money is involved.

## Step 7: check and hand over

```
node "scripts/genome.mjs" check genome.json
```

The path is relative to this skill's folder. The script needs only Node and uses no network. Rules,
fields and exit codes are in `references/record.md`; a finished record is
`examples/evolution-of-trust.json`. Without Node, go through the rules by hand and say that the check
was not run.

Tell the user in plain words: the moves with the evidence for each, the best argument against, what
was not measured, and who made the work with a link. Then ask what they want to make.
**original-script** takes the record and the user's own facts from there.

If the creator or a reader says something is wrong, correct it and add the date, the old text and the
new text to `corrections`.
