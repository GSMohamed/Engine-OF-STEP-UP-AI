# GSM v10.1 — Upload Guide for the 4 Remaining Large Artifacts

`main` currently carries 7 of the 11 files of the v10.1 consistent set (commits
`a830de6` → `bb656a6`). The remaining 4 files exceed the API text channel used for
the direct pushes and must be uploaded manually (one git command or 4 drag-drops):

| File | Repo path | Size | SHA-256 (first 16) |
|---|---|---|---|
| `model_v10_1_nosem.json` | `model-engine/cv-analyzer-engine-v2/model_v10_1_nosem.json` | 2.41 MB | `4a7108e250dfacf3` |
| `ontology.snapshot.json` (v10_1) | `model-engine/cv-analyzer-engine-v2/ontology.snapshot.json` (replaces old v7 copy) | 2.84 MB | `e989f71b24e502f` |
| `tech_tree_v10.json` | `model-engine/cv-analyzer-engine-v2/tech_tree_v10.json` | 668 KB | `9b3c32d13158c34` |
| `p10_parity_sample.json` | `model-engine/cv-analyzer-engine-v2/p10_parity_sample.json` | 136 KB | `90d2c711de0cd86` |

Until they land, `npx tsx serve-p7.ts` cannot boot (it defaults to
`model_v10_1_nosem.json`) and `npx tsx test-v10-inference.ts` cannot run — the
exact breakage class of v10's `6874578`.

## One-shot script (recommended)

The upload package (`v10_1_github_upload/`) shipped alongside this work contains
the 4 files + `SHA256SUMS.txt` + `push_v10_1.sh`. On any machine with git and
push rights:

```bash
bash push_v10_1.sh
```

It verifies SHA256 → clones main → copies the 4 files into the engine dir →
confirms the 7 already-pushed files → commits and pushes.

## Web UI alternative

GitHub → main → "Add file" → "Upload files" → drag the 4 files → commit with
message `P10.1 v10.1 (6/6): the 4 large artifacts — completes the 11-file set`.

## Acceptance gate (run after either method)

```bash
cd model-engine/cv-analyzer-engine-v2 && npm install
npx tsx test-v10-inference.ts    # 41 passed, 0 expected failures
npx tsx serve-p7.ts              # boots the v10.1 production stack
```

Legacy stacks stay loadable: `P7_MODEL=model_v7.json P7_CAL=p9-calibration.json npx tsx serve-p7.ts`.
