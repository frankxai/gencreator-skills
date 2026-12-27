---
name: job-story
description: "Turns one finished job into a short vertical video made from the business's own photos and clips: asks for the missing facts, writes a shot list that opens on the result and then shows problem, work, detail, result and next step, checks consent and sources, and builds the video with titles and captions. Use when a trade, studio, shop or service business says 'make a video of this job', 'turn these before and after photos into a reel', 'show this renovation', 'video from my project photos', or hands over a folder of pictures from finished work. Not for cutting one existing video (use video-edit), clips from a long recording (use shorts-from-long), or filming something new (use studio-session)."
---

# Job story

One finished job, told with the real pictures, in 20 to 45 seconds. The script does the building.
Your work is choosing pictures, asking for facts and writing few words.

```
node "../video-engine/scripts/vid.mjs" assemble edit.json --footage footage.json --out job-video.mp4
```

The path is relative to this skill's folder. `video-engine` is a sibling and must be there. The
fields are in `../video-engine/references/assemble.md`, an example in `examples/edit.json`.

## Step 1: see what is there

Read the footage register (`footage.v1`). Look at every picture you plan to use. If there is no
register, say so: someone has to record what each file shows and who agreed to it. You may write
the entries as a draft, with `people`, `plates`, `address` and consent on `unknown`.

Never write `granted`, and never fill in `checked_by`. Only a named person can do that, after
looking at the picture. Say which files wait for it.

## Step 2: ask for what is missing

Ask in one message, and only for what you do not have:

1. What was the problem when you arrived?
2. What did you do, in the order you did it?
3. What was hard about it, or what would a customer not notice?
4. What is true now that was not before?
5. Which numbers may be said (days, square metres, age of the house), and where is each written down?
6. What should a viewer do next, and at which link?

Do not guess an answer and do not make one up to fill a shot. Without a number, write the sentence
without a number. Never name the customer or the place unless there is written consent.

## Step 3: write the shot list

| Part | Shows | Length |
|---|---|---|
| Result | The best finished picture, with a title of 2 to 5 words | 3 to 4 s |
| Problem | What it looked like before | 3 to 4 s |
| Work | One to three pictures or clips of the work | 3 to 5 s each |
| Detail | A close view of the hard or careful bit | 3 s |
| Result | The finished work again, from another side | 3 to 4 s |
| Next step | A calm picture. The `cta` stands on it | 4 s |

- At least six shots, 20 to 45 seconds in all.
- If there is no picture for a part, ask for one or leave the part out and say so. Never show
  another job as if it were this one.
- A picture that was drawn or made by a computer gets a `label`, such as `Illustration`. This is
  not optional.
- One caption is one plain sentence, about 12 characters for each second. Not every shot needs one.
- `push` for a finished room or a detail, `pan` for a wide or tall picture, `none` for clips.
- Clips: choose `in_s` and `out_s` from what you saw in the clip, not from its length.
- Every fact in a title or caption goes into `claims` with its source, in the same words. "The
  customer said so on the phone, 3 December" is a source. "Known" is not.
- `audio` is null unless the user names a file and what allows its use.

Show the list as a table with the words and let the user correct it before you build.

## Step 4: build and look

1. Run with `--dry-run`. If it refuses, pass on every reason in plain words. Never get around a
   refusal by changing the register, the hash or the source.
2. Build. Read the warnings and settle each one.
3. Take one picture from the middle of each shot (`vid.mjs trim` and `thumbs`, or ask the user to
   play it) and look: is the right thing in frame, is text covering it, does a face or a number
   plate show that the register does not mention? If one does, stop and say so.
4. Hand over the video, the report and the `.otio` cut for an editor. Say which channels the
   consent covers. Posting is the user's step.
