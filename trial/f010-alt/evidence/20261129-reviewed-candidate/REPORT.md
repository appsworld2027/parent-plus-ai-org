# REPORT — f010-quality-drift

**Status**: Bounded green candidate `056facd2c24b7d38876795a3e4ffdc7a135296e1` (run 46232907216) passes 309/309 Node, 78/78 F010, 21/21 frontier. Original red 46227347358 on head `706e2c0146a1c9d402eea3db04581257ed1b891b` (parent `1738fa8027e094c95aeb944916668588799123fe`, guard blob `b3be2886aad2abe86799951e505cea47153ae822`) produced 12 false accepts across 6 drift patterns in both modes. Follow-up regex red 46232449105 (4/299) and property-context red 46232751962 (4/309). Focus and package deletion committed green. Concise.

**Controller assistance**: Kilo authored verified regex patch; controller authored Git plumbing, lexical and scoped-threshold repair, property-context correction. Explicitly not autonomous success.

**Remaining independent qualification**: Code review Qwen APPROVE 46232984796 bound exact SHA; earlier one correct finding (regex threshold) fixed, one incorrect finding (negative-threshold interpretation) rejected. Document/route qualification pending. Static heuristic limits (AST, runtime coverage, env vars, dynamic helpers, unsupported frameworks) recorded as review-required. Ambiguous refactors require independent review — no invented semantic certainty.

**Next action**: Obtain independent exact document review, qualify and integrate existing canonical Maya/Dev/Rex workflow. No merge, release, or stage advancement.