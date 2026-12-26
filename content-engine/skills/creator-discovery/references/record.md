# The creator.v1 record

The shape is in `references/creator.schema.json` (JSON Schema, draft 2020-12). The file may hold one record or a
list. There is no `schema` field in this record; the name creator.v1 lives in the schema file.

```
node "scripts/creator.mjs" check creators.json [--json]
```

| Exit code | Meaning |
|---|---|
| 0 | In order. There may still be notes |
| 1 | A rule is broken. Each line says what and how to fix it |
| 2 | The file could not be read, or the command was typed wrongly |

## What check refuses

- A missing, empty or unknown field, or one of the wrong type.
- A work, process note, collaborator or link without a full web address. `activeSince` with a year and
  no source.
- Pronouns without a process note that says where the person states them.
- `emerging` without a process note.
- An e-mail address or a phone number with a country code, anywhere.
- A count of followers, subscribers, views or likes, except inside `quote`, where it is their own words.
- Fields that would score or rank a person.
- A quote of more than 25 words. A date that does not exist. A `oneLine` of more than one sentence.
- The same `slug` twice in a list.

It also prints notes: when every process note comes from search extracts, and when a list of four or
more holds nobody emerging.

## What check cannot see

It does not open sources, so a wrong fact with a real address passes. It does not recognise a street
address, a birth date or a local phone number in a sentence. Look for those yourself.

## Fields that need a word

| Field | Write |
|---|---|
| `slug` | The name in small letters with hyphens. It is what `creatorSlug` in a genome points to |
| `activeSince` | The first public work you can show. If you worked it out, say so in `limits` |
| `works[].licence` | As named on the work, or `not stated`. `not stated` means nobody may reuse it |
| `processNotes[].sourceDate` | `2017`, `2017-09` or `2017-09-20`, or `null` when the page has no date |
| `processNotes[].readHow` | `file` when you opened the page or file, `search extract` when you saw only a result |
| `corrections` | `{date, was, now}`. Keep the old text, so that readers can see what changed |
