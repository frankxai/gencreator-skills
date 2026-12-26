# The creative-genome.v1 record

The shape is in `references/creative-genome.schema.json` (JSON Schema, draft 2020-12).

```
node "scripts/genome.mjs" check genome.json [--json]
```

| Exit code | Meaning |
|---|---|
| 0 | In order. There may still be notes |
| 1 | A rule is broken. Each line says what and how to fix it |
| 2 | The file could not be read, or the command was typed wrongly |

## What check refuses

- A missing, empty or unknown field, or one of the wrong type.
- A move that cites no evidence, or an id that does not exist. More than three moves. An id used twice.
- `creator states it` without a `quoted` item among the move's evidence.
- A `measured` or `quoted` item without a source and a locator.
- A quote of more than 25 words, anywhere in the record.
- `scored` without a value, a median above 0, at least 10 earlier posts, a measure and a source, or with
  a score that is not value divided by median. A score on any other status.
- An empty `against`. A `reading` that does not start with `Reading: ` or runs over one sentence.
- A date that does not exist.

It prints a note, and passes, when an observed item has no source, when `seen in several works` rests
on one source, and when an unmeasured result is not mentioned in `notMeasured`.

## What check cannot see

Whether you looked. An invented observation with a neat locator passes. So does a rights note that is
wrong. A second person who opens three of the locators finds out in five minutes.

## Sources and locators

| You | `source` | `locator` |
|---|---|---|
| read a page or file | Its address, with the commit when it is code | Line, heading or paragraph |
| watched or listened | The address of the work | Time or time range |
| ran or played it yourself | "Own run of" and the version, with the settings | What you put in and which steps you counted |

An own run counts as `measured` only if someone else could repeat it from what you wrote.

## Quotes

Put their words in quotation marks inside `claim`: `The page asks: "What should you do?"`. In a
`quoted` item without marks, the whole claim counts as the quote. original-script reads these quotes to
make sure nobody repeats them.

## From an outlier.v1 record

| outlier.v1 | `result` |
|---|---|
| `status: scored` with a score | `status: scored`; copy `value`, `median`, `score`, `compared` |
| `status: too_few` | `status: too_few`; `value` and `compared` copied, `median` and `score` null |
| `too_new`, `missing_metric`, or a median of 0 | `status: not_measured`, all numbers null, and the reason in `notMeasured` |

`measure` is what was counted, usually `views`. `source` is the file name and the post's address.
Its `first_line` can become a `quoted` item and its `first_frame` an `observed` one, with the post as
source. Its `mechanism` is a reading. Do not turn it into evidence.

## From a gencreator.video-breakdown.v1 report

| Report | Genome |
|---|---|
| A claim of kind `observation` | An `observed` item. `source` is `video_ref`, `locator` is the time range of the evidence it cites, such as `0:03 to 0:07` |
| Transcript words | A `quoted` item, at most 25 words |
| A length or a time taken from `beats` | A `measured` item |
| A claim of kind `hypothesis` | Never evidence. It may help with `reading` or `against` |
| A modality that is missing, such as `audio` | A line in `notMeasured` |
