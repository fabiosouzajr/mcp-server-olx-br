# Disguise automation with a desktop browser user agent

olx.com.br answers 403 to headless Chromium's own user agent and 200 to a desktop browser's (measured 2026-12-14). The project owner decided the server sends a desktop browser user agent, and that this is the only disguise allowed: no stealth plugins, CAPTCHA solving, proxy rotation or other fingerprint spoofing, and a block is reported rather than retried.

## Considered Options

- A visible browser with its real user agent: not tested.
- Not supporting olx.com.br at all.

## Consequences

- `robots.txt` disallows the search query strings (`q`, `o`, `ps`, `pe`, `sf`, `sp`) and `/vi/`, which the server uses. Getting past the 403 does not make these permitted. OLX's terms of use have not been reviewed.
- OLX can close this at any time, and the server then stops working.
- The server is distributed only as source on GitHub, not as an npm package.
