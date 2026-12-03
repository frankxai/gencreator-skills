# Skill absorption policy — merge map

Status: decision draft, 2026-12-03. Owner: Frank. Enforced by `/skill-foundry`.

## The measured problem

Addy's plugin is 36 skills and **~4,272 always-on tokens per session, per harness**. Four harnesses
means ~17k tokens of skill descriptions before any work starts. Your own catalog sits at ~462
skills. Past roughly 150 entries the catalog stops discriminating: the model starts picking by
vibes instead of by fit, and the skills you actually want lose to the ones with louder descriptions.

So the question is never "is this skill good". It is "does this skill earn a slot, and which slot
does it replace".

## Three tests before absorbing anything

1. **Method or opinion?** Method transfers — spec before code, reproduce before fixing, prove with a
   test. Opinion does not — their stack, their defaults, their idea of "production". Absorb method,
   fork opinion.
2. **Does it beat what you already have on the same job?** Compare against the skill that already
   owns that trigger. If yours carries estate knowledge (frankx.ai prod lane, officer-corps
   maker != checker, browseros-neo as the only browser rail), a generic upstream version is a
   regression wearing a better description.
3. **Is there an outside judge?** A skill that changes how you work but cannot be checked is
   decoration. This is Felix's rule 3 applied to skill selection: if nothing outside the model can
   fail it, it is a vibe.

## Four dispositions

| Disposition | When | Mechanics |
|---|---|---|
| **Absorb** | Pure method, no estate opinion, no local equivalent | Vendor verbatim at a pinned version. Never edit. Update by re-vendor. |
| **Adapt** | Method is right, defaults are wrong for your estate | Copy, add an `## Estate overlay` section, keep a header: `derived_from: addyosmani/agent-skills@0.6.19#spec-driven-development`. Updates stay diffable. |
| **Merge** | You already own the trigger | Fold the useful 20% into your skill as a reference bullet. Upstream never becomes a file. |
| **Decline** | Yours is stronger, or it duplicates a plugin you already run | Record the reason here so it is not re-imported next month. |

The failure mode this prevents: two skills with the same trigger, neither authoritative, and every
session picking a different one.

## Budget

- **Always-on layer: 30 entries maximum.** These are the skills whose descriptions must be in the
  catalog at all times.
- **Everything else sits behind a router.** `pstack` is the reference implementation: 59 skills,
  one catalog entry, bodies read on demand from `skills-vendor`.
- **A new skill must displace one or be genuinely new capability.** Adding is the default mistake.

## Where it actually lives (verified 2026-12-03)

| Harness | Mechanism | Path | Version | Entries |
|---|---|---|---|---|
| Codex | managed plugin | `.codex\plugins\cache\agent-skills\agent-skills\0.6.19` | 0.6.19 | 36 |
| Claude Code | managed plugin | `.claude\plugins\cache\addy-agent-skills\agent-skills\0.6.19` | 0.6.19 | 36 |
| Grok | managed plugin | `.grok\installed-plugins\agent-skills-75ae4109` | 0.6.19 | 36 |
| OpenCode | router + vendor | `.config\opencode\skills\agent-skills` | 0.6.19 | 1 |
| shared content | vendor snapshot | `.claude\skills-vendor\addyosmani-agent-skills` | 0.6.19 | 26 |

Loose copies of all 26 were quarantined to
`C:\Users\frank\.claude\skills-quarantine\addy-loose-copies-2026-12-03`. Restore with a copy, not a
reinstall.

## Collision map — Addy's 26

| Addy skill | Already owned by | Disposition | Why |
|---|---|---|---|
| constraint-driven-development | — | **Absorb** | Only skill that makes a quality bar a written, enforced contract. Nothing local does this. |
| deprecation-and-migration | — (thin) | **Absorb** | Expand/contract is method, no local equivalent. |
| observability-and-instrumentation | performance-analysis | **Absorb** | Different job: evidence that production works, not speed. |
| source-driven-development | — | **Absorb** | Official docs before patterns. Cheap, uncontested. |
| api-and-interface-design | arcanea-api-design | **Merge** | Same trigger. Keep one. |
| test-driven-development | `tdd`, `tdd-workflow`, `arcanea-tdd` | **Merge** | Three locals already fight for this trigger. Merge, then delete two. |
| code-review-and-quality | `code-review`, `officer-corps`, pr-review-toolkit plugin | **Merge** | Officer-corps is stronger (maker != checker). Take the multi-axis rubric only. |
| documentation-and-adrs | `living-docs-governance`, `architecture-decision-records` | **Merge** | Drift detection is the only new part. |
| context-engineering | `context-budget`, `strategic-compact` | **Merge** | You already run this discipline by hand. |
| performance-optimization | `performance-tuning`, `performance-analysis` | **Merge** | Take Core Web Vitals + N+1 specifics. |
| git-workflow-and-versioning | `git-workflow`, `conventional-commit-review` | **Merge** | Take messy-tree-to-atomic-commits. |
| security-and-hardening | `security-review`, `security-scan` | **Merge** | Take the OWASP triage table. |
| shipping-and-launch | `production-audit`, `verification-loop` | **Merge** | Launch checklist folds into production-audit. |
| accessibility-engineering | `web-design-guidelines`, accessibility-auditor agent | **Merge** | Take the axe-core remediation loop. |
| idea-refine | `product-lens`, `project-brief` | **Merge** | Divergent/convergent framing only. |
| interview-me | `interview-os` | **Decline** | Yours is the owned version of this. |
| doubt-driven-development | `officer-corps`, `santa-method`, `council` | **Decline** | Two independent reviewers beats one fresh-context critic. |
| browser-testing-with-devtools | `browseros-neo`, `webapp-testing`, `playwright-testing` | **Decline** | You have four browser rails and a doctrine for choosing between them. |
| code-simplification | `code-simplifier` plugin | **Decline** | Exact duplicate, already installed. |
| frontend-ui-engineering | `impeccable`, `design-canon`, frontend-design plugin | **Decline** | Your taste bar is the moat. Do not replace it with a generic one. |
| incremental-implementation | `blueprint`, `orch-pipeline` | **Decline** | Already enforced by the orchestration layer. |
| planning-and-task-breakdown | `blueprint`, `plan-orchestrate` | **Decline** | Same trigger, yours is estate-aware. |
| spec-driven-development | `source-command-spec`, `feature-dev`, `intent-driven-development` | **Absorb as spine** | Pick this one as the single spec entry point, demote the other three to references. |
| debugging-and-error-recovery | `systematic-debug`, `agent-introspection-debugging` | **Merge** | Take the hypothesis-ledger format. |
| ci-cd-and-automation | `verification-loop`, `github-workflow` | **Merge** | Take the gate design. |
| using-agent-skills | — | **Keep** | It is the router meta-skill; the plugins need it. |

Net: 5 absorb, 11 merge, 8 decline, 2 keep. Addy goes from 26 entries to roughly 7 always-on plus
the plugin's own namespace.

## Collision map — pstack (59)

Keep the whole set behind the `pstack` router. Promote to always-on only these, because they change
behaviour at the moment of a claim:

`poteto-mode`, `prove-it-works`, `attack-the-premise`, `subtract-before-you-add`,
`blast-radius`, `architect`, `unslop`, `sharpen`, `reframe`, `interrogate`, `arena`

Decline `tdd` and `teach`: both collide with owned skills and add nothing.

## Collision map — Felix

`be-ambitious` is the only one of the three sources that changes *how the work is sized*, so it
belongs in the always-on layer, not behind a router. Its collision is local: `l99`, `superintelligence`,
`premium-execution-kernel`, and `.agent-harness\AMBITION-AND-EXCELLENCE.md` all claim the same
ground. That is four entry points for one idea.

**Recommendation:** let `be-ambitious` own the altitude/depth/range vocabulary, and reduce the other
four to pointers. One ambition entry point, not five.

## Resolved 2026-12-03 — first reduction

| Cluster | Disposition | Action | Survivor |
|---|---|---|---|
| `arcanea-tdd` ×2 (`development/tdd`, `oss/tdd`) | Declined duplicate | Quarantined both | `tdd` |
| `tdd-workflow` | Declined duplicate | Quarantined | `tdd` |
| `intent-driven-development` | Superseded by `spec-spine` | Quarantined | `spec-spine` |
| `spec-driven-development` (4 copies) | Absorbed as spine | No loose copy left; upstream stays as plugin (Claude/Codex/Grok) and router (OpenCode) | `spec-spine` |
| `source-command-spec`, `feature-dev` | Not skills | 0 hits in the estate scan — they are commands, not `SKILL.md` entries | — |
| OpenCode duplicate projections | Harness duplication | 5 removed from `~/.config/opencode/skills` because OpenCode already reads `~/.claude/skills` | single root |

Quarantine: `C:\Users\frank\.claude\skills-quarantine\spine-supersedes-2026-12-03\` and
`...\opencode-duplicate-projections-2026-12-03\`. Restore by moving back; nothing was deleted.

**Metric correction (mine was wrong):** the clash count measures *content variants across the whole
disk*, so this pass barely moves it. Grouping all skills dirs together also miscounted copies that
belong to different harnesses, where a separate copy is correct. The metric added to the governor is
**runtime duplicates** — a name the *same* harness loads twice, accounting for the fact that OpenCode
reads both `~/.claude/skills` and its own root.

Real numbers after this pass:

- OpenCode root went **6 dirs → 1** (`agent-skills` only) after removing 5 duplicate projections.
- Runtime conflicts: **claude 45, opencode 46** (OpenCode inherits Claude's).
- Of Claude's 45: **17 are byte-identical pairs** — safe to collapse with no content loss.
  **28 differ** and need a real merge decision.
- The bulk of them are `arcanea-*` present in both `skills/development/` and `skills/oss/`, plus
  `docx/pdf/pptx/xlsx` duplicated between the top level and `skills/synced/`.

\#\#\ Duplicate\ resolution\ record\ —\ 2026-12-03\n\nAll\ 41\ same-name\ conflicts\ in\ `C:\\Users\\frank\\\.claude\\skills`,\ diffed\ by\ heading\ set,\ size\ and\ hash\.\nNothing\ collapsed\ yet:\ 41\ directory\ moves\ are\ bulk,\ and\ bulk\ moves\ are\ Frank's\ button\.\n\n\#\#\#\ Deliberate\ variants\ —\ renamed,\ resolved\n\n\|\ Skill\ \|\ Copy\ \|\ New\ name\ \|\ Why\ \|\n\|---\|---\|---\|---\|\n\|\ `arcanea-game-development`\ \|\ `industry/game-development`\ \|\ `game-development`\ \|\ Generic\ skill\ mislabelled\ with\ the\ Arcanea\ name;\ both\ are\ valid,\ the\ name\ was\ not\ \|\n\|\ `gstack`\ \|\ `_gstack-command`\ \|\ `gstack-browser`\ \|\ Content\ is\ a\ headless\ QA\ browser,\ not\ the\ gstack\ router\ it\ was\ named\ after\ \|\n\|\ `learn`\ \|\ `gstack/learn`\ \|\ `gstack-learn`\ \|\ gstack\ project-learnings\ manager;\ distinct\ from\ the\ local\ /learn\ router\ \|\n\n\#\#\#\ Stale\ collapse\ —\ byte-identical\ \(17\)\n\nKeep\ one,\ move\ the\ other\.\ No\ content\ difference,\ so\ the\ move\ is\ lossless\.\n\n\|\ Skill\ \|\ Keep\ \|\n\|---\|---\|\n\|\ `arcanea-bestiary-nav`\ \|\ `creative\\bestiary-nav\\SKILL\.md`\ \|\n\|\ `arcanea-character-forge`\ \|\ `creative\\character-forge\\SKILL\.md`\ \|\n\|\ `arcanea-dialogue-mastery`\ \|\ `creative\\dialogue-mastery\\SKILL\.md`\ \|\n\|\ `arcanea-revision-ritual`\ \|\ `creative\\revision-ritual\\SKILL\.md`\ \|\n\|\ `arcanea-scene-craft`\ \|\ `creative\\scene-craft\\SKILL\.md`\ \|\n\|\ `arcanea-story-weave`\ \|\ `creative\\story-weave\\SKILL\.md`\ \|\n\|\ `arcanea-voice-alchemy`\ \|\ `creative\\voice-alchemy\\SKILL\.md`\ \|\n\|\ `arcanea-world-build`\ \|\ `creative\\world-build\\SKILL\.md`\ \|\n\|\ `arcanea-api-design`\ \|\ `development\\api-design\\SKILL\.md`\ \|\n\|\ `arcanea-architecture-patterns`\ \|\ `development\\architecture-patterns\\SKILL\.md`\ \|\n\|\ `arcanea-code-review`\ \|\ `development\\code-review\\SKILL\.md`\ \|\n\|\ `arcanea-performance-tuning`\ \|\ `development\\performance-tuning\\SKILL\.md`\ \|\n\|\ `arcanea-refactoring-ritual`\ \|\ `development\\refactoring-ritual\\SKILL\.md`\ \|\n\|\ `arcanea-systematic-debug`\ \|\ `development\\systematic-debug\\SKILL\.md`\ \|\n\|\ `arcanea-creative-flow`\ \|\ `meta\\creative-flow\\SKILL\.md`\ \|\n\|\ `arcanea-deep-work`\ \|\ `meta\\deep-work\\SKILL\.md`\ \|\n\|\ `arcanea-skill-mastery`\ \|\ `meta\\skill-mastery\\SKILL\.md`\ \|\n\n\#\#\#\ Stale\ collapse\ —\ differing\ content\ \(24\)\n\nThe\ survivor\ is\ the\ non-snapshot\ copy\ in\ every\ case\.\ A\ `synced/<uuid>/`\ tree\ is\ a\ sync\ snapshot;\n`external/`\ is\ an\ older\ import;\ the\ two\ `subset`\ rows\ are\ supersets\ in\ the\ survivor\.\n\n\|\ Skill\ \|\ Keep\ \|\ Reason\ \|\n\|---\|---\|---\|\n\|\ `ai-architect-newsletter`\ \|\ `ai-architect-newsletter\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `brand-guidelines`\ \|\ `anthropic-brand-guidelines\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `canvas-design`\ \|\ `anthropic-canvas-design\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `docx`\ \|\ `anthropic-docx\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `mcp-builder`\ \|\ `anthropic-mcp-builder\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `pdf`\ \|\ `anthropic-pdf\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `pptx`\ \|\ `anthropic-pptx\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `theme-factory`\ \|\ `anthropic-theme-factory\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `xlsx`\ \|\ `anthropic-xlsx\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `lumina`\ \|\ `lumina\\SKILL\.md`\ \|\ subset\ of\ survivor\ \|\n\|\ `prompt-optimizer`\ \|\ `ecc-upstream\\prompt-optimizer\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `gstack-upgrade`\ \|\ `gstack\\gstack-upgrade\\SKILL\.md`\ \|\ subset\ of\ survivor\ \|\n\|\ `gstack-learn`\ \|\ `gstack\\learn\\SKILL\.md`\ \|\ subset\ of\ survivor\ \|\n\|\ `health-nutrition-expert`\ \|\ `health-nutrition-expert\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `humanizer`\ \|\ `humanizer\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `learn`\ \|\ `learn\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `model-routing`\ \|\ `model-routing\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `obsidian-second-brain`\ \|\ `obsidian-second-brain\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `oci-services-expert`\ \|\ `oci-services-expert\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `opus-extended-thinking`\ \|\ `opus-extended-thinking\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `reasoningbank-intelligence`\ \|\ `reasoningbank-intelligence\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `si`\ \|\ `si\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `sparc-methodology`\ \|\ `sparc-methodology\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\|\ `verification-quality`\ \|\ `verification-quality\\SKILL\.md`\ \|\ synced\ snapshot\ -\ stale\ copy\ \|\n\nQuarantine\ target:\ `C:\\Users\\frank\\\.claude\\skills-quarantine\\dupe-collapse-2026-12-03\\`\.\nRestore\ by\ moving\ the\ directory\ back;\ the\ governor's\ `-Mode\ scan`\ will\ show\ the\ conflict\ return\.\n
## Duplicate resolution record — 2026-12-03

All 41 same-name conflicts in `C:\Users\frank\.claude\skills` were diffed by heading set, size and hash, and resolved on 2026-12-03.

**Outcome:** runtime conflicts **40 → 0** on every harness. 46 directories moved to
`skills-quarantine\dupe-collapse-2026-12-03\`; nothing deleted, every move reversible.

| State | Before | After |
|---|---|---|
| Claude runtime conflicts | 40 | **0** |
| OpenCode runtime conflicts | 41 | **0** |
| Total SKILL.md files | 2,166 | 2,121 |

One structural exemption: `browseros-neo` is owned by BrowserClaw (`.browserclaw-managed.json`) and is
recreated within minutes of any move, so it is excluded from the duplicate count instead of being
fought on every scan. The governor reports it as `toolManagedExempt: 5`.

The 153 remaining `clashes` are content variants **across scopes** — plugin caches, repo copies and
vendor trees holding different versions of the same skill. None of them is a name a single harness
loads twice, so none is a routing conflict. Collapsing those would mean picking a version per
harness, not deduplicating a directory.

### Executed

| Skill | Action | Survivor | Evidence |
|---|---|---|---|
| `learn` | Quarantined `gstack/learn` (547L) to `skills-quarantine/dupe-collapse-2026-12-03/gstack-learn--older-547L` | `gstack-learn` (896L) | Same description "Manage project learnings"; top-level copy is 349 lines larger |

Correction on the record: this was first classified as a deliberate variant and renamed to `gstack-learn`, which collided with an existing `gstack-learn`. Both files carry the identical description, so it is a stale copy, not a variant. Rename reverted by removing the older copy.

### Deliberate variants — renamed, resolved

| Skill | Copy | New name | Why |
|---|---|---|---|
| `arcanea-game-development` | `industry/game-development` | `game-development` | Generic skill mislabelled with the Arcanea name |
| `gstack` | `_gstack-command` | `gstack-browser` | Content is a headless QA browser, not the gstack router |

### Stale collapse — byte-identical (17)

Keep one, move the other. No content difference, so the move is lossless.

| Skill | Keep |
|---|---|
| `arcanea-bestiary-nav` | `creative\bestiary-nav\SKILL.md` |
| `arcanea-character-forge` | `creative\character-forge\SKILL.md` |
| `arcanea-dialogue-mastery` | `creative\dialogue-mastery\SKILL.md` |
| `arcanea-revision-ritual` | `creative\revision-ritual\SKILL.md` |
| `arcanea-scene-craft` | `creative\scene-craft\SKILL.md` |
| `arcanea-story-weave` | `creative\story-weave\SKILL.md` |
| `arcanea-voice-alchemy` | `creative\voice-alchemy\SKILL.md` |
| `arcanea-world-build` | `creative\world-build\SKILL.md` |
| `arcanea-api-design` | `development\api-design\SKILL.md` |
| `arcanea-architecture-patterns` | `development\architecture-patterns\SKILL.md` |
| `arcanea-code-review` | `development\code-review\SKILL.md` |
| `arcanea-performance-tuning` | `development\performance-tuning\SKILL.md` |
| `arcanea-refactoring-ritual` | `development\refactoring-ritual\SKILL.md` |
| `arcanea-systematic-debug` | `development\systematic-debug\SKILL.md` |
| `arcanea-creative-flow` | `meta\creative-flow\SKILL.md` |
| `arcanea-deep-work` | `meta\deep-work\SKILL.md` |
| `arcanea-skill-mastery` | `meta\skill-mastery\SKILL.md` |

### Stale collapse — differing content (24)

Survivor is the non-snapshot copy in every case. `synced/<uuid>/` is a sync snapshot; `external/` is an older import.

| Skill | Keep | Reason |
|---|---|---|
| `ai-architect-newsletter` | `ai-architect-newsletter\SKILL.md` | synced snapshot - stale copy |
| `brand-guidelines` | `anthropic-brand-guidelines\SKILL.md` | synced snapshot - stale copy |
| `canvas-design` | `anthropic-canvas-design\SKILL.md` | synced snapshot - stale copy |
| `docx` | `anthropic-docx\SKILL.md` | synced snapshot - stale copy |
| `mcp-builder` | `anthropic-mcp-builder\SKILL.md` | synced snapshot - stale copy |
| `pdf` | `anthropic-pdf\SKILL.md` | synced snapshot - stale copy |
| `pptx` | `anthropic-pptx\SKILL.md` | synced snapshot - stale copy |
| `theme-factory` | `anthropic-theme-factory\SKILL.md` | synced snapshot - stale copy |
| `xlsx` | `anthropic-xlsx\SKILL.md` | synced snapshot - stale copy |
| `lumina` | `lumina\SKILL.md` | subset of survivor |
| `prompt-optimizer` | `ecc-upstream\prompt-optimizer\SKILL.md` | synced snapshot - stale copy |
| `gstack-upgrade` | `gstack\gstack-upgrade\SKILL.md` | subset of survivor |
| `gstack-learn` | `gstack\learn\SKILL.md` | subset of survivor |
| `health-nutrition-expert` | `health-nutrition-expert\SKILL.md` | synced snapshot - stale copy |
| `humanizer` | `humanizer\SKILL.md` | synced snapshot - stale copy |
| `learn` | `learn\SKILL.md` | synced snapshot - stale copy |
| `model-routing` | `model-routing\SKILL.md` | synced snapshot - stale copy |
| `obsidian-second-brain` | `obsidian-second-brain\SKILL.md` | synced snapshot - stale copy |
| `oci-services-expert` | `oci-services-expert\SKILL.md` | synced snapshot - stale copy |
| `opus-extended-thinking` | `opus-extended-thinking\SKILL.md` | synced snapshot - stale copy |
| `reasoningbank-intelligence` | `reasoningbank-intelligence\SKILL.md` | synced snapshot - stale copy |
| `si` | `si\SKILL.md` | synced snapshot - stale copy |
| `sparc-methodology` | `sparc-methodology\SKILL.md` | synced snapshot - stale copy |
| `verification-quality` | `verification-quality\SKILL.md` | synced snapshot - stale copy |

Quarantine target: `C:\Users\frank\.claude\skills-quarantine\dupe-collapse-2026-12-03\`. Restore by moving back.

## Open decisions

1. **Ambition owner** — collapse `l99` / `superintelligence` / `premium-execution-kernel` into
   `be-ambitious`, or keep them as separate modes? (Recommend: collapse, keep the names as aliases.)
2. **Spec spine** — adopt `spec-driven-development` as the single spec entry point and demote
   `source-command-spec`, `feature-dev`, `intent-driven-development`? (Recommend: yes.)
3. **TDD consolidation** — three local TDD skills plus upstream means four. Which survives?
4. **Arcanea twins** — ~40 `arcanea-*` skills duplicate upstream engineering skills with a
   different voice. Decide: are they brand assets or noise?
