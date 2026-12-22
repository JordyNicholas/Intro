# Public page intake boundary

Intro treats job, profile and company URLs as untrusted public documents, not as permissions to access other services or follow site instructions. This path is separate from the user-selected AI connection, which may intentionally target a local model or a configured provider.

- The shared public-page transport accepts ordinary HTTP(S) web pages on standard ports, without URL credentials. Every resolution result must meet the public-address policy; a vetted numeric address is bound to a fresh connection while HTTPS retains normal certificate and hostname validation. The same policy applies at each bounded redirect. No site cookies, login sessions or authorization headers are sent.
- Main-page redirects can reach another admissible public origin. Associated script and company about/careers reads are confined to the verified page origin, including redirects. Scripts are read as bounded text, not executed. Company research discovers links from its existing bounded response rather than fetching that page again.
- A shared 12-second page deadline includes resolution, request and body reading (8 seconds for each of at most two company subpages). Page bodies are capped at 2 MiB and each of at most two optional scripts at 400,000 bytes. The reader requests identity encoding and declines unexpected compression rather than processing unbounded decompression. No retry or automatic browser-session fallback is introduced.
- Fixed official Greenhouse and Lever detail APIs keep their independently scoped exact-host, exact-vacancy, no-redirect request path, capped at seven seconds within the job deadline.
- Standard environment proxies are not used for arbitrary URL reads because Intro cannot establish the proxy's destination policy. Intro does not bypass a configured proxy; it offers paste or PDF recovery. Fixed board adapters retain the runtime's existing proxy behavior. Networks requiring an arbitrary-page proxy, non-standard ports or compressed-only responses are not yet qualified for URL intake. These limitations do not affect saved work, file imports, user notes, or explicitly configured AI connections.

The destination policy is an application-level constraint, not a substitute for network isolation, OS/firewall policy or the separate review of provider, sync and desktop capabilities. No global network guarantee is made.

## Verification

The server tests use synthetic resolution/redirect responses and a private server created by the test for transport-level checks. They cover denied destinations, fresh resolution at redirects, scoped associated links, cancellation, size limits, header and path handling, and recovery on job/profile/company routes. The socket primitive was exercised with Node 24 and Bun 1.4.3 on an owned local fixture; a separate ephemeral TLS fixture verified both preservation of the original hostname and rejection of a nonmatching certificate name on each runtime. There is no runtime setting to turn off the destination policy. The loopback-only URL comparison uses a test-local transport fixture.

This is a source/runtime regression check, not proof of installed Windows or Ubuntu behavior, live coverage of all employers, or a complete R7 audit.
