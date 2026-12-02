# Security policy

Intro is a personal project maintained by one person. Please report security issues privately and keep technical details out of public issues.

## Scope

This policy covers security issues in Intro, including:

- Exposure of profiles or CVs stored in `localStorage` or the optional libSQL mirror.
- Exposure of API keys in browser session storage or through desktop secret handling.
- Cross-site scripting in the TipTap editor and security issues in the `mammoth` or `unpdf` import parsers.
- Server-side request forgery in job URL import, company research, and profile URL import.

Use GitHub Issues for ordinary bugs, usability feedback, and inaccurate AI output.

## Supported versions

Security fixes apply to `main` and the latest release.

## Reporting a vulnerability

Use **GitHub Security Advisories → Report a vulnerability** when private vulnerability reporting is available. If the option is unavailable, contact [JordyNicholas](https://github.com/JordyNicholas) privately through the maintainer’s GitHub profile.

Include reproduction steps, the affected version or commit, the browser or desktop environment, and the impact. Use synthetic data in the report.

## Response

The maintainer aims to respond within seven days on a best-effort basis. Timing for a fix depends on the issue.

## Coordinated disclosure

Keep the details private until a fix is available or 90 days have passed, whichever comes first. Say whether you would like credit in the advisory.

## Privacy and good-faith research

Reports of exposure of personal information take priority. Use your own environment and data for testing, and protect other people’s data.
