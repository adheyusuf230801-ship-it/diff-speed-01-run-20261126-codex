[![make.fun bounty](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/adheyusuf230801-ship-it/diff-speed-01-run-20261126-codex/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/adheyusuf230801-ship-it/diff-speed-01-run-20261126-codex/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)

A faster drop-in replacement for makefun-diff 1.0.0 that returns its exact patch for every input — same edit script, same tie-breaks, same patch text — in roughly a third of the CPU time. Lines are interned to integer ids, and Myers's greedy search runs on Int32Array frontier snapshots with the winning path reconstructed by backtracking, instead of allocating a path object and a linked list at every step.

Run with Node.js 22: `node main.ts`. It reads every case from /input/cases.json (or $MAKEFUN_INPUT_DIR), answers each with run() from solve.js, and writes /output/answers.json (or $MAKEFUN_OUTPUT_DIR). Pure Node.js standard library, deterministic, no network.
