# Codex handoff

Implement the approved Tech2Elevate V2 desktop-first UX refresh in the existing application. Read `DESIGN_V2.md`, then inspect the full-resolution PNGs in `screens/` and the static HTML references for layout details. These are the design targets, not a new application or a replacement backend. The screenshots use synthetic data; do not hardcode it.

First audit the repository and map each screen to existing routes, components, API contracts, data models, and permissions. Identify functional gaps, especially active-versus-selected week, multiple focus topics, historical understanding observations, and the presenter timer. Prefer existing libraries, components, APIs, storage, and authentication. Document any unavoidable data/API changes before implementing them. Preserve all unrelated functionality and avoid architectural churn.

Implement the shared design system and navigation, then each mapped screen. Make the active/selected week distinction and four neutral understanding options exact. Maintain keyboard accessibility, responsive behavior, clear persistence feedback, and historical data integrity. Run existing tests plus targeted UX regression tests; render the implemented desktop pages and compare them against the reference PNGs. Report deviations and limitations, and do not call a mock interaction complete if it is not connected to the existing backend.
