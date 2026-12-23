# Browser Inbox and sign-out sessions #785

Active follow-up to #780 under Core #2289 and #2317. Use the existing
browser session transport for Inbox list, counts and mutations, preserving
response validation and absence handling. Never forward a local session
to a different origin or follow a redirect with the credential. Explicit
sign out clears both local credentials and local-root opt-in promptly,
requests revocation of any existing session at the same-origin Core proxy
with a bounded lifetime, and removes authenticated query data. Network
failure must not restore access in the tab. Keep unrelated sign-in paths
unchanged. Verify with generated sessions, test both success and unavailable
Core, and exercise the actual built UI in Chromium. No publication.
