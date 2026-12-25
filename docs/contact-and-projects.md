# Contact and GitHub projects

## Contact

The Contact section shows three cards, one per platform. They are set in `profile.contact.socials` (`src/content/profile.ts`) and drawn by `src/ui/SocialLinks.tsx`:

| Platform | Shown | Link |
|---|---|---|
| GitHub | AB-060 | https://github.com/AB-060 |
| Instagram | abdallahi.sidina | https://www.instagram.com/abdallahi.sidina/ |
| WhatsApp | +22248115983 | https://wa.me/22248115983 |

- **Card content:** the platform's icon (inline SVG in `currentColor`, no external image), its name and the username or number.
- **Links:** each card opens in a new tab with `target="_blank"` and `rel="noopener noreferrer"`. Its accessible name says so.
- **Hover and keyboard focus:** a white sweep inverts the card, the icon tilts and the arrow turns.
- **Layout:** three columns on wide screens, one column on portrait screens.

**History.** An earlier version had a contact form and a mail endpoint (`server/contact.ts`, `api/contact.ts`, nodemailer). It was removed with its tests, the `.env.example` file and the nodemailer dependency. The site no longer needs a server or any secret.

## GitHub projects

The Projects section (titled "Projects") lists the repositories of github.com/AB-060. No status line, repository count or profile link is shown above the cards: only the cards themselves.

- **Rule:** every repository owned by the account is listed if it is not a fork and has a non-empty description. Excluded: `AB-060` (profile README) and `abdallahi.cheikh` (this website and its 3D digital twin; its files and repository are untouched).
- **Snapshot:** `npm run sync:github` writes `src/content/github-projects.json` from the public API, with no token needed. Repositories without a description are written to `withoutDescription` for review and are not shown.
- **Live refresh:** in the browser, `src/lib/github.ts` asks the public API once per session (cached 30 minutes). New described repositories appear, edited descriptions update, and deleted ones disappear. If GitHub is slow or down, the saved snapshot stays.
- **Main language:** GitHub labels Flutter apps by their generated desktop runners (C++, CMake). When a repository has a `pubspec.yaml`, the card shows Dart; the GitHub label is kept in the tooltip.
- **Technologies:** taken from each repository's README, file tree or topics (`profile.github.tech`).
- **Descriptions:** GitHub's own descriptions are shown word for word, including the French ones. Markdown bold markers are removed. Descriptions cut off at GitHub's 350-character limit end with "…".
- **Links:** a "Live site" link appears only when the repository's GitHub homepage is a deployment (`*.vercel.app` and similar); other homepages are shown as "Homepage".
- **Images:** none of the repositories has screenshots in its README, so the cards have no preview images rather than invented ones.
- **Not on GitHub:** Eindak, a team project with a private repository, is shown last as a dashed card marked "Team repository (private)", without a link.
