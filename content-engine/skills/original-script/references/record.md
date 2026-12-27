# The original-script.v1 file

The shape is in `references/original-script.schema.json` (JSON Schema, draft 2020-12).

| Command | Does |
|---|---|
| `check <script.json> [--genome genome.json] [--json]` | Checks the rules below |
| `sheet <script.json> --out sheet.md [--genome genome.json] [--overwrite] [--json]` | Checks, then writes the recording sheet. Writes nothing when a rule is broken |

| Exit code | Meaning |
|---|---|
| 0 | In order. There may still be notes |
| 1 | A rule is broken. Each line says what and how to fix it |
| 2 | A file could not be read or written, or the command was typed wrongly |

## What check refuses

- A missing, empty or unknown field, or one of the wrong type.
- A spoken line that names no material and is not marked `opinion`, or names material that is not there.
- A spoken number that is not in the material the line names, the subject or `viewerDoes`. A number in an opinion.
- `uses` may hold `"opinion"` next to material ids when one line does both. The numbers still need the material.
- More spoken words than fit at 2.6 a second.
- Lines that do not start at 0, overlap, are out of order, or run past `own.seconds`.
- An empty `borrowed`, `changed` or `mine`, or more than one sentence in one of them.
- With `--genome`: another genome id than `from.genome`, a move that the genome does not have, and six
  words in a row from its quotes in the title, the spoken text or a `show`.

It prints a note, and passes, when no genome was given, when no line rests on material, when material is
not used, and when `show` holds digits that are not in the material.

## How numbers are read

Digits and number words in English and German count: `25`, `twenty-five` and `fünfundzwanzig` are the
same number, and so are `50K`, `50,000` and `50.000`. Not counted: `one` on its own, ordinals such as
`third`, and `half`, `double` or `twice`. Write years in digits. The sign and the unit are not compared,
so `5 kg` passes when the material says `5 m`. Read those yourself.

## What check cannot see

- A claim without a number. "Everyone does this" passes if the line names any material. Compare each line
  with its material by eye.
- Material that is itself invented.
- A copied idea, picture or tune. It compares words only, and only with the quotes in the genome.
- Fast or slow speakers. 2.6 words a second is a calm pace; a number such as `50,000` counts as one word
  but takes longer to say.
