---
name: original-script
description: "Writes an original, recording-ready script from the user's own facts and one move borrowed from another work: what to say, what to show, for how long, and a note on what was borrowed, what was changed and what is theirs. Use when someone has a creative-genome record or a technique they admire and wants their own video or talk from it, or asks for a script or shot list they can record today from material they have. Asks for the user's facts first and does not invent any. Writes a Markdown recording sheet. Not for taking the other work apart (use creative-genome), not for captions, posts or essays, and not for rewriting someone else's script in other words."
---

# Original script

The move comes from someone else. Everything the viewer learns comes from the user. This skill keeps
those two apart and ends with a sheet the user can hold while recording.

## Step 1: ask for the user's own material

Ask before you write. Take what they have already said and ask only for the rest, at most five
questions in one message:

1. What is it about, in one sentence?
2. Tell me one time it happened: where, who, what went wrong or surprised you?
3. Which numbers do you know for certain, and from where?
4. What can you show: a place, an object, a screen, your hands?
5. What should the viewer be able to do afterwards, and how long may it be?

Write each answer as one `own.material` entry, close to their words. If a file or a page of theirs holds
the facts, read it and use those.

**Do not invent.** No example customer, no round number, no "many people say", no quote. If the script
needs a fact that is not there, ask for it. If the user can't answer now, write the script without it
and list the gap when you hand over. If there is no material at all, stop here and say what you need. A
script made of guesses is not a draft, it is a problem for the person who reads it into a camera.

## Step 2: choose one move

Read the `creative-genome.v1` record. Take one move, not all of them. Choose the one whose `breaks` line
does not describe the user's case, and read its `against` before you lean on it.

No record? If the user names a work, make one with **creative-genome** first. If they only describe a
technique, write a short record of it with what they saw as `observed` evidence. A script needs a
move that someone can point to.

## Step 3: move the idea, leave the rest

Say the move in one sentence without the other work's subject. Then build it again from the user's
material. Change at least two of these: the medium, the setting, the order, who acts, what is at stake.

Put the two next to each other. If a viewer who knows the first would say "that is the same video",
change more.

## Step 4: write the lines

Each line has a start (`at`), a length, words to say, a picture and the material it rests on.

- Write what a person says aloud. Short words, one thought a line. Read it out.
- 2.6 words a second at most. A silent line has `say: ""`; the viewer sometimes needs time to look or choose.
- `show` is something the user can film or already has. "Dynamic visuals" can't be filmed. "Your hand
  turns the card over" can.
- When a shot plays out again something that already happened, or stands in for it, say so in the picture:
  "as it was this morning", "example". Never film a result that did not happen.
- `uses` names the material ids. A line that is a view and not a fact gets `"opinion"`. An opinion has no
  numbers in it.
- Write years and large numbers in digits.
- Open with the thing itself. No greeting, no "in this video".
- End on what the viewer can do, from `viewerDoes`. Do not promise a result.

## Step 5: borrowed, changed, mine

One sentence each, true and plain. `borrowed` names the move. `changed` says what is different.
`mine` says what only this person could bring; if you can't fill it, go back to step 1.

## Step 6: check, then write the sheet

```
node "scripts/script.mjs" check script.json --genome genome.json
node "scripts/script.mjs" sheet script.json --genome genome.json --out sheet.md
```

Paths are relative to this skill's folder. The script needs only Node and uses no network. With
`--genome` it also looks for words copied from the other work; without it, it says that this was not
checked. Rules, fields and exit codes are in `references/record.md`;
`examples/how-a-post-gets-its-score.json` is a finished one.

Change the script, not the sheet. Writing the sheet again with `--overwrite` replaces everything in it,
so put your own set-up notes in your message or in a second file.

Without Node, write the sheet by hand as a table of time, say, show and source, and say that the check
was not run.

## Step 7: hand over

Give the user the sheet first. Then say:

- which facts you still need, or could not check,
- which line you are least sure of, and another way to say it,
- whose move it is, with a link. A thank-you in the description is kind even when no licence asks for it.

The check looks at form. Whether the script is any good shows when it is read aloud, so ask the user
to do that once before the camera is on.
