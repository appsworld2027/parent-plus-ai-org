# Actual source integration — C2 batch 1

Source review is based on exact original commit blobs, not patch ancestry. These are isolated synthetic helpers and tests only, not approved routes, actual agent receipts, or live provider eligibility evidence. No original workflows, secrets, network clients or run scripts were restored. The existing frozen-plan artifact remains associated with its historical exact source revision 6b6902e6ab85a54b7cf0fcf45efbf62ebe350339; future qualification must deliberately select its exact source, and any new plan must be frozen again for the updated source.

| Original source branch | Exact source commit | Extracted implementation and tests |
|---|---|---|
| `review/nim-per-file-20261128` | `da5d190603974f9335647750dc58a48bbdcee32c` | `trial/nim-per-file/transport.mjs`, `trial/nim-per-file/transport.test.mjs` |
| `review/nim-hybrid-planning-20261128` | `2de0edf5503d020096c109afb751032c247dead0` | `trial/nim-hybrid-planning/compile.mjs`, `trial/nim-hybrid-planning/compile.test.mjs` |
| `review/nim-alternate-review-20261128` | `87815da83f8be750fe483c0dc6b6619996d3c17b` | `trial/nim-alternate-review/select.mjs`, `trial/nim-alternate-review/select.test.mjs` |
| `review/nim-glm-exact-review-20261128` | `dc2103aaca5d9e1fd22239f8fe835106338ebaed` | `trial/nim-glm-review/select.mjs`, `trial/nim-glm-review/select.test.mjs` |

All original source refs and archive patches are preserved. The tests are now part of `npm run ai:verify`, invoked by Organization quality. The transport uses an injected callback in fixture-only tests; no invocation provider is configured. Reviewer selection is catalogue filtering, not admission or authorization. The hybrid compiler retains `qualification:false`; planning screen pass is not autonomous execution. CI and independent review remain mandatory before any adoption beyond this integration candidate.

## Batch 2 — OpenRouter exact-review deterministic helpers

Exact source: `54d81f24262bff24b0c9c58c3a3a2092f1ebfdf9` from `review/openrouter-free-exact-review-20261128` (evidence-only). Extracted catalogue filter, future-dependency completion verifier, review-provenance gate and original tests; also three exact synthetic evidence fixtures required by the provenance tests. Catalogue screen is offline and must never be interpreted as provider-enforced billing eligibility. No live provider clients, run scripts or workflows imported. Add adversarial catalogue-type controls before repair. The historical chain verifier requires its original casebook revision and full exact receipt set; it remains held rather than weakening its binding.
