# Isolated Q-001 qualification pilot

The controller has no workflow trigger and never changes the qualification or product ledger. Its tests simulate the provider wire responses. A green suite is not a live provider result, a role admission, a billing measurement, or proof of autonomous feature delivery.

For a live attempt, a founder reviews and publishes the inactive example as a separate human-authored change under `.github/workflows/`. Configure two protected environments restricted to main with a reviewer gate, a dedicated no-charge OpenRouter credential only in `q001-builder`, and a dedicated no-charge Groq credential only in `q001-reviewer`. Configure the same fresh random signing key of at least 32 bytes in both environments. Do not reuse a multi-provider credential bundle. Do not enter secrets in a PR, issue, chat or shell output.

After merging the human workflow, reserve one manual run from main. While the builder is pending environment approval, set that specific run ID and exact checked-out commit as `Q001_RUN_ID` and `Q001_SOURCE_SHA` in both environments. Verify the protections and unexpired registry before approving either job. Do not approve or broaden the selection for any other run. Both jobs fail closed if any check is absent; a re-run is not permitted.

Review the matched run’s artifacts, both provider request IDs, the signed author and independent reviewer evidence and the deterministic 5-field fixture score. Do not infer billing from the signed route classification; verify provider records separately. Remove the two run variables after the attempt. Do not mutate the ledger on either outcome. The repository’s separate role admission and real product delivery gates still apply.
