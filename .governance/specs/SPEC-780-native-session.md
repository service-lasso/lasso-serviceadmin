# Explicit native session transport (#780)

For service-lasso/service-lasso#2289, allow an explicit development-only
native session proxy mode. It must be off by default. Restrict both ends
to IPv4 127.0.0.1, the actual local listening port and a fixed HTTP Core
origin. Reject foreign browser requests, proxy identity claims, ambiguous
credentials and malformed native session headers before forwarding.
Preserve existing direct-port and trusted ingress behavior outside the new
mode. Do not convey cookies, Authorization or raw proxy identity. Never
derive authority from the peer address. The Rust gateway authenticates
each session and remains the only authorization decision maker.

Exercise default stripping, bounds and UI session transport with real
HTTP servers. Independently exercise the packaged runtime and Rust gateway
using generated short-lived credentials, Chromium login, role denial,
logout, gateway restart and failed session reuse. Preserve separate source,
package and release claims. No deployment or catalog update here.
