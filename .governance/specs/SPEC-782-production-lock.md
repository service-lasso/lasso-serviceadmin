# Production lock refresh (#782)

Unblock #780 with a patched es-toolkit resolution through recharts
for GHSA-mc5p-3gj7-h877. Retain the declared dependency ranges, frozen
install, audit levels and existing functional gates. Confirm a single
patched production copy and preserve all unrelated resolutions.
No publication or deployment.

The unchanged tooling audit following production success also requires
Vite >=8.3.7 (GHSA-p4f5-76q4-ffq7) and parse5 >=8.1.1 via jsdom
(GHSA-wp8c-jm64-5g84). Refresh these locked toolchain copies within the
declared ranges. Keep the high audit threshold and production audit intact.
