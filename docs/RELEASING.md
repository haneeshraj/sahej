# Releasing

How a version of Sahaj goes from the repository to a download people install.

## What ships

| File | What it is |
|---|---|
| `release/Sahaj-<version>.zip` | The download: the `.zxp`, **Install Sahaj.bat** and **Uninstall Sahaj.bat** (Windows), **Install Sahaj.command** (macOS), **READ ME FIRST.txt** and **LICENSE.txt** |
| `release/Sahaj-<version>.zxp` | The signed extension, for ZXP installers |

Both come from `npm run package`. The installer scripts and the read-me live in
[`tools/share`](../tools/share); the version is filled in from `package.json`. The extension itself
carries `LICENSE` and `THIRD-PARTY-NOTICES.txt`, the licenses of the libraries bundled into it
(the build collects them from esbuild's list of inputs and stops if one has no license file).

## One-time setup

1. **Adobe's ZXPSignCmd.** Download it from
   [Adobe-CEP/CEP-Resources](https://github.com/Adobe-CEP/CEP-Resources/tree/master/ZXPSignCMD)
   (Windows: `4.1.103/win64/ZXPSignCmd.exe`; macOS: the `4.1.3/macOS` build). Put it anywhere
   under `.tools/zxpsigncmd/` in this repository (ignored by git), or set `ZXPSIGNCMD` to its path.
   The Windows 4.1.103 executable has the git blob hash
   `a62ef2f2b123f3c19284d3bbdafaab9192131777` (5,518,896 bytes); `git hash-object <file>` checks it.
2. **A certificate.**
   - For testing: `npm run package -- --self-signed` creates `.tools/certs/sahaj-self-signed.p12`
     (valid ten years) with a random password stored next to it. Both are ignored by git.
   - For a public release: a code-signing certificate in `.p12` form. Keep it outside the
     repository; pass its path with `--cert` and its password in `SAHAJ_CERT_PASSWORD`.

Certificates, passwords, `.tools/` and `release/` never go into the repository (`.gitignore`
covers them).

## Making a release

1. Set the version in `package.json` (the manifest, the host script and the panel read it from
   there) and add the changes to [CHANGELOG.md](../CHANGELOG.md).
2. `npm run verify`: type checks, unit tests and the build.
3. If anything under `src/host` or `src/core` changed: `npm run test:ae` (see
   [VERIFICATION.md](VERIFICATION.md)).
4. If the interface changed: `npm run screenshots` to refresh the README images, and look at them.
5. Package:

   ```sh
   npm run package -- --self-signed
   # or, with your certificate:
   SAHAJ_CERT_PASSWORD=... npm run package -- --cert path/to/certificate.p12
   ```

   The script makes a release build, checks it (no development files, no symlinks, the right
   version, the license files present), signs it, verifies the signature and writes the download. ZXPSignCmd's errors are
   reported without its arguments, which hold the password.
6. Try the download on a machine without a development copy: unzip, install, open
   **Window > Extensions > Sahaj** in After Effects, run a few tools, uninstall.
7. Tag the commit (`git tag v<version>`) and publish a release with `Sahaj-<version>.zip`
   attached (and the `.zxp` for people who use a ZXP installer).

## Notes

- **Timestamps.** `--tsa <url>` timestamps the signature, so it keeps validating after the
  certificate expires. ZXPSignCmd 4.1.103 for Windows was seen to crash with every timestamp
  server tried (November 2026); the script says so if it happens. Without a timestamp the
  signature is only as long-lived as the certificate, which is why the self-signed one lasts ten
  years.
- **Loading.** The installer scripts set `PlayerDebugMode` for CEP 11 and 12, which lets After
  Effects load extensions that do not come from Adobe Exchange. They set only that value and leave
  the rest of the key alone.
- **Platforms.** Adobe lists a 2024 known issue with packages signed on one platform and installed
  on the other ([KnownIssue2024.md](https://github.com/Adobe-CEP/CEP-Resources/blob/master/ZXPSignCMD/KnownIssue2024.md)).
  The installer scripts unpack the package themselves, so they do not depend on it; if a ZXP
  installer refuses a package on a Mac, sign that one on a Mac.
- **Adobe Exchange.** Listing Sahaj there is optional and goes through Adobe's developer
  distribution portal and review; nothing in Sahaj depends on it.
