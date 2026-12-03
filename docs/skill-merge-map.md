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

## Open decisions

1. **Ambition owner** — collapse `l99` / `superintelligence` / `premium-execution-kernel` into
   `be-ambitious`, or keep them as separate modes? (Recommend: collapse, keep the names as aliases.)
2. **Spec spine** — adopt `spec-driven-development` as the single spec entry point and demote
   `source-command-spec`, `feature-dev`, `intent-driven-development`? (Recommend: yes.)
3. **TDD consolidation** — three local TDD skills plus upstream means four. Which survives?
4. **Arcanea twins** — ~40 `arcanea-*` skills duplicate upstream engineering skills with a
   different voice. Decide: are they brand assets or noise?
