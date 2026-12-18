# Security policy

## Supported versions

Zero to scale has one maintained version: the newest commit on the main branch. Only that gets security fixes.

## Reporting a vulnerability

**Do not open a public issue for a security problem.** Report it privately through GitHub's private
vulnerability reporting: on the repository's page, open the **Security** tab and choose
**Report a vulnerability**. Only the maintainer can read the report.

If the **Report a vulnerability** button is not there, private reporting has not been switched on for the
repository yet. Then open a public issue titled "Security contact request" that says only that you have a
security report and asks for a private channel. Put no details of the problem in it.

Please include:

- the commit you tested;
- what you did and what you saw, in the smallest steps that show it;
- what an attacker would gain, for example script running in a reader's browser.

Never put credentials or private material in a report or an issue.

## What to expect

Reports are handled on a best-effort basis; no response or fix time is promised. This is a small project
with one maintainer. Please give the maintainer a chance to ship a fix before you share the details.

## What is in scope

The app is static files. It makes no request to any host but its own until a reader taps "Play at ...", and
then it loads one YouTube frame (see "What loads from other hosts" in `README.md`). It has no server code, no
account, no cookie and no secret. The most useful reports are about the page running script it should not
(for example, from text in `data/full.json`) or about a request it should not make.
