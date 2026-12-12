# How I worked

## Goal

Build and document Project Ray as a motion-tracking prototype, then separate software evidence from hardware evidence when the supplied gyro failed to provide a reliable signal.

## AI tools used

- Google Gemini — used for [fill in the exact activities and dates].
- OpenAI Codex — used for repository analysis, implementation support, debugging discussion, documentation, and planning. Attach the complete session logs separately, unchanged.

## Connectors, MCP servers, and plugins

Fill this table with the exact tools used in the sessions being submitted. If a tool was not used, write `Not used` rather than inferring it.

| Tool/server/plugin | Purpose | Evidence or session |
| --- | --- | --- |
| OpenAI Codex desktop | Repository and documentation work | [fill in] |
| Gemini | [fill in] | [fill in] |
| GitHub / `gh` CLI | Repository and issue workflow | [fill in] |
| Other connector/plugin | [fill in or Not used] | [fill in] |

## Repositories, templates, and prompt libraries

- Project Ray repository: `thesohamdatta/Project-Ray`.
- Other repositories/templates/prompt libraries: [fill in exact names or `None`].

## Scripts and automations

- PlatformIO firmware build/test commands documented in the root README.
- Python viewer bridge, mock packet source, CSV logger, analyzer, and test suite.
- CAD build/check/export scripts under `cad/`.
- Other scripts or automations: [fill in exact names or `None`].

## Working principle

AI suggestions were treated as hypotheses to verify against datasheets, source code, tests, and bench behavior. Physical measurements are not replaced by generated or simulated values.
