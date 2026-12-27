# vid.mjs assemble

Builds one finished video from a shot list. The same list, footage and ffmpeg give the same file.

```
node "scripts/vid.mjs" assemble edit.json --footage footage.json --out job-video.mp4 [--channel instagram] [--dry-run] [--overwrite]
```

It writes three files next to each other:

| File | Holds |
|---|---|
| `job-video.mp4` | The video: 30 frames a second, H.264, sound at -14 LUFS |
| `job-video.report.json` | Each shot's time, source hash and texts, the claims, the channels every shot has consent for, notes, and the hash of the video |
| `job-video.otio` | The cut for a human editor, in OpenTimelineIO format: originals, in and out points, order. Texts and labels are markers, moves are not included |

If anything is wrong it lists every problem at once, exits with a code other than 0 and leaves no file.

## The shot list, `edit.v1`

| Field | Meaning |
|---|---|
| `schema` | `edit.v1` |
| `id`, `client`, `language` | Text. `language` is a code such as `de` |
| `aspect` | `9:16`, `4:5`, `1:1` or `16:9` |
| `shots` | The list below, in order |
| `claims` | `text` and `source` for every fact the video states. No source, no video |
| `cta` | `text` and `link`, or null. Stands on the last shot in the title's place |
| `audio` | `file` and `licence`, or null for silence. The sound of the clips is not used |
| `accent` | Optional colour, such as `#F2B33D` |

| Shot field | Meaning |
|---|---|
| `file`, `sha256` | The original, read from the folder of the shot list, and its hash |
| `hold_s` | Seconds, for a photo |
| `in_s`, `out_s` | Seconds, for a clip |
| `motion` | `none`, `push` (slowly closer) or `pan` (slowly sideways, or up on a tall photo) |
| `caption` | One or two short lines. A longer text is split into cards over the shot's time |
| `title`, `kicker` | Optional. A large headline, and a small line above it |
| `label` | Optional. Small text in the top corner for the whole shot. Use it to mark an illustration |
| `focus` | Optional: `left`, `center`, `right`. Which side to keep when a wide picture is cropped |
| `fit` | Optional: `crop` or `blur`. `blur` shows the whole picture on a blurred copy of itself. It is the default in 9:16 when the register says `vertical_ok: false` |

`title`, `kicker`, `label`, `focus`, `fit` and `accent` are optional additions to `edit.v1`.

## When it refuses

- A file's hash differs from the list.
- Consent is missing, refused or withdrawn, names no channel, or no single channel covers all shots.
  With `--channel`, consent must cover that channel.
- People, plates or address are `yes`, `unknown` or not filled in, and `checked_by` names nobody.
  "unknown" or "nobody" is not a name.
- A claim has no source, or the audio has no licence.
- A text does not fit, or the typeface has no sign for it, such as an emoji.

The same consent rules hold for an audio file that is in the register. `--overwrite` only replaces
an earlier, unchanged result of this command.

If the shot list, the register or an original changes while the video is being made, nothing is
written. Run it again.

If the register lists the same file twice, every entry must pass.

It warns, but goes on, when a text has a number that no claim covers, a caption is too long to
read, a picture is small, or the sound ends early. Read the warnings: the check for numbers is
simple and does not find a claim made in words.

## Look

Titles are set in Bricolage Grotesque and everything else in Instrument Sans, both shipped in
`assets/fonts` under the SIL Open Font License. Text is measured with those files, so lines break
the same everywhere. In 9:16 all text stays in the shared safe box of `platform-specs`
(x 65 to 900, y 270 to 1250).

## Limits

- "The same file" was checked on one computer. Another ffmpeg version may encode differently.
- Hard cuts only. No clip sound, no transitions, no right-to-left or Asian scripts.
- iPhone HEIC photos need converting to JPEG first with most ffmpeg versions.
- Photos with clear parts stand on white.
- `in_s` counts from the start of the file and is met to the nearest 1/30 second.
- HDR phone clips are converted, which needs an ffmpeg with the `zscale` filter.
- The `.otio` file holds full paths of this computer. Check that before you pass it on.
