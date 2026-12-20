# OpenCLI fork collaboration

This fork uses the upstream OpenCLI command registry and runtime.

For migrated platform capabilities, consult [the migration guide](docs/upa-migration.md) and the platform's capabilities/abilities.yaml and capabilities/implementations.yaml. Use the upstream [adapter authoring skill](skills/opencli-adapter-author/SKILL.md) when implementing or replacing a capability.

Preserve stable capability identifiers, record all implementation sources and versions, and choose an existing suitable platform command before introducing a new one. Validate read operations against real platform data. For write operations, check the intended account, input, target and prerequisites before execution and verify the resulting platform state afterward. Preserve pending confirmation evidence and avoid duplicate execution.

This fork's changes require Git commits with unique nonempty Client, Model, Changes and Reason trailers. Configure the tracked .githooks directory and .gitmessage template on new clones. Do not alter upstream commits. Record actual verification evidence and limitations for changed capabilities.

Credentials, account identifiers, logs and local working data belong outside the repository. For model-related acceptance exercises use an explicitly selected low-cost model when execution is necessary; prefer read-only verification and dry-runs.
