# Kingdom Connect UI and UX handover

Updated 5 December 2026. Start here when resuming member UI and UX work in a new chat, with another assistant, or with another engineer. Check `git status --short` and `git log -5 --oneline` before editing because this handover distinguishes committed work from work in progress.

## Design direction

- The task is to improve the UI and UX of the existing member app in phases. The December UI/UX Design PDF shows suggested Android layouts and journeys. Use it to understand hierarchy and interactions, then develop a layout suited to the desktop website and adapt it to smaller viewports.
- Use the new brand direction from the December Brand Guidelines. Royal Purple (`#4A2C82`) leads, Kingdom Gold (`#D99A1E`) is an accent, and the light surfaces are white and soft lavender. Use Sora for headings and Inter for forms and body copy. The guide includes dark-theme tokens, 12 px default corners, and 48 px minimum touch targets.
- The official logo assets are in [the member brand folder](../apps/member/assets/brand/logos). Each of the five variants is available as PNG and SVG. Use the horizontal wordmark on light surfaces, the reversed wordmark on dark surfaces, the crown mark for compact placements, the monochrome mark for single-color uses, and the app icon for launcher and favicon work. The public web headers use the supplied PNG wordmarks to preserve their lettering across browsers.
- The user previously selected the **See what’s possible** desktop Welcome concept, with sample opportunities beside the signup action. Treat it as a starting point for the desktop exploration in the new brand. Review a rendered design before applying the direction to the next phase.
- The December PRD and SRS describe possible changes to signup, roles, navigation, and scoring. Reconcile those with [the repository PRD](prd.md) and the current app before changing product behavior. This pass covers visual design and usability, including accessible controls, responsive layouts, and English and Kiswahili copy.

## Current state

| Area | Status | Work and evidence |
| --- | --- | --- |
| Public Welcome and account entry | Committed in `29e4341` | The **See what’s possible** web layout uses the official wordmark with lavender and gold accents. Signup, login, email-code entry, phone sign-in, forgot password, and recovery share the web layout. Dense desktop forms scroll independently. Narrow screens use page scrolling. Live email and SMS delivery were outside the checks. |
| Opportunities | Updated | Browse groups search, categories, and filters in one panel. Phones use a scrollable category row. Results are separated from the desktop tools, and listing details keep the action rail available while reading. The Home link can open the Tenders category. |
| December documents | Reviewed | Read the README, PRD, SRS, user manual, brand guidelines, and UI/UX Design. The mobile screen concepts informed the direction. Desktop mockups for the updated brand are still open. |
| Official logo assets | Applied on member web | The Welcome, account entry, Terms, and Privacy headers use the horizontal and reversed wordmarks. Signed-in navigation uses the crown. Native screens, the launcher icon, and favicon still need a branding pass. |
| Web entry colors and fonts | Applied locally | Welcome and account screens use the December light and dark palette, Sora for headings, and Inter for forms and body text. The startup loading screen uses Royal Purple with a static violet halo. The [self-hosted fonts and licenses](../apps/member/public/brand-fonts) serve the startup and account screens. |
| Identity verification | First layout pass committed in `29e4341` | The overview puts progress above the checklist, highlights the current step, and gives its Continue button more room on phones. Step forms have a segmented progress indicator and a separate action row. Review status inherits the shared web brand. |
| Member navigation | Updated | Desktop uses a centered destination group, evenly padded header, and separate search and account controls. On phones, the main header exposes Search and an inset dock highlights the active tab. Opportunities keeps its full label on one line. Search dismisses on outside press or Escape on web. |
| Member web motion | Phases 1–3 complete | Welcome has a brief staggered entrance. Pointer-opened header Search fades and slides, with immediate focus and dismissal. Full-page loaders have a single violet and gold background drift. The shared web sheet slides from the bottom with a synchronized backdrop fade. The verification receipt marks a successful submission with a short checkmark animation. The new motion follows the system reduced-motion preference. |
| Member Home | Updated | Verified Home leads with a photo, greeting, and one primary action. Desktop gives discovery the wider column and places requests and activity beside it. Read-only Home shows verification progress and a separate row for the next action before the opportunities. |
| People and profiles | Updated | The directory groups its search and filters, gives Professionals and Businesses a shared tab treatment, and separates profile links from connection actions. Desktop profiles put the avatar and actions in a light, responsive header. Phones use the shared detail header without a second colored band. |
| Messages | Updated | Desktop gives the inbox and conversation separate scrolling areas and keeps the composer visible. The conversation follows new messages while the reader is near the end. Phone inbox and conversation layouts use the shared visual language, and filtered lists explain when nothing matches. |
| Growth | Updated | The hub uses a responsive grid for Events, Training, Ideas, and Milestone plans. Phones surface active plans and joined training ahead of the schedule. Schedule rows keep their status readable at narrow widths. |
| Account and Settings | Updated | Account links, language controls, and sign-out have separate rows. The Settings menu and privacy controls have back navigation. Alerts and My Data use the same page width and shared brand. |
| Member web theme | Applied to the root layout | Member web routes inherit the December palette and typography through the app layout. Icons that use the shared palette follow the active web theme. |
| My reports | Updated | The report history groups references, dates, and labeled outcomes. The heading and link back to Account stay visible while loading or retrying. |

The branch was `dulla/opportunities-ui` when this handover was written. The working tree also had an existing change in `apps/member/src/lib/auth.tsx`. Inspect current changes and stage only the work intended for a commit.

## Where to resume

Review Welcome, Search, the loader, the filter sheet, and the verification confirmation on desktop and phone. The preview server was stopped at the branch owner's request.

1. Review screen-specific layouts for secondary destinations, starting with News. Training and event details and notifications also remain open.
2. Verify email-code entry and the verification wizard in the authenticated app when a test session is available.

Run the web app with `pnpm member:web`. For account previews, start at `/welcome`, `/login`, `/sign-up`, `/phone-sign-in`, `/forgot-password`, or `/recover`. The email-code route requires a session awaiting confirmation. Consult [the UI and UX workflow](../context/memory/ui-ux-workflow.md) and [the screen inventory](screens.md) for further context.

## Keep this handover current

Prepare and verify changes locally. The branch owner handles pushes and opens pull requests.

At the end of each completed UI or UX task, update **Current state** and **Where to resume**. Add a short dated record below for changes that affect the next session. Include the affected screens, what was implemented, what was verified, what still needs review, and the commit or PR if one exists. Record decisions and blockers near the work they affect. Leave credentials and personal data out of the handover.

### Task log

| Date | Task | Result and what remains |
| --- | --- | --- |
| 3 December 2026 | Establish the living handover | Recorded the updated brand and the role of the mobile references, captured committed and local work, and documented the next desktop design pass. Official logo delivery and desktop visual review remain open. |
| 3 December 2026 | Import the official logos | Wired the supplied wordmarks into the Welcome and shared web account headers. Member typecheck and formatting passed. Playwright with Chrome checked Welcome and signup at 320, 390, 768, and 1440 px, and login, phone sign-in, forgot password, and recovery at 390 and 1440 px. Also checked the reversed wordmark, the Kiswahili switch, and the phone sign-in link back to Welcome. The session-gated email-code screen still needs a rendered check. The next phase is the desktop and responsive design pass with the new colors and fonts. |
| 3 December 2026 | Apply the December colors and fonts | Applied the new brand to public web entry and startup. The Welcome hero has localized, static purple and gold glows. Form surfaces stay solid. Chrome verified Welcome, login, signup, forgot password, and recovery at 320, 390, 768, and 1440 px. |
| 3 December 2026 | Start the verification refresh | Reworked the overview and step forms. Member typecheck and all 26 verification component tests passed. The browser sign-in attempt did not reach the email-code screen, so authenticated visual QA is pending. First Home remains open. |
| 3 December 2026 | Refresh member navigation | Updated desktop and phone navigation, search focus, language access, and active states. Member typecheck and all 29 navigation tests passed. Chrome checked the rendered shell at eight widths from 320 to 1440 px, including compact search focus and the Kiswahili switch. |
| 3 December 2026 | Redesign member Home | Redesigned verified and read-only Home around their primary actions. Member typecheck and 29 Home and read-only component tests passed. Chrome rendered both Home states with fixture data at 320, 390, 960, and 1440 px. |
| 3 December 2026 | Redesign Opportunities | Grouped discovery controls, clarified result titles and deadlines, and resized the detail action rail. Member typecheck and 64 Opportunities and Home component tests passed. Chrome checked fixture-powered browse and detail at 320, 390, 960, and 1440 px and exercised category switching. |
| 3 December 2026 | Refresh People and profiles | Updated the directory tabs, search, cards, and profile information hierarchy. Chrome validated the directory and profile with fixtures at 320, 390, 960, and 1440 px, including switching People tabs and showing masked contact details. |
| 3 December 2026 | Refresh Messages | Updated the inbox, conversation, composer, and filtered empty states. All 10 message component tests passed. Chrome checked the desktop and phone layouts, the search empty state, and sending a message using fixture data. |
| 3 December 2026 | Refresh Growth | Updated the discovery grid, schedule, and access to active plans and training. Typecheck and all three Growth tests passed. Chrome checked four widths and exercised schedule filtering using fixtures. |
| 4 December 2026 | Complete the member web rollout | Finished Account and Settings, applied the brand through the member web layout, and updated Terms and Privacy to use the official wordmark. Chrome checked Account, Settings, and privacy controls with fixtures and checked the public Welcome, Terms, and Privacy routes at 320, 390, 960, and 1440 px. |
| 4 December 2026 | Refresh My reports | Redesigned the report history and outcome labels. Member typecheck and all six report tests passed. Chrome verified the list at 320, 390, 960, and 1440 px and checked the empty state with fixture data. |
| 4 December 2026 | Refine navigation, Home and loading | Centered the desktop header, introduced a phone dock, and improved search dismissal. Signed-in Home greets members using local time in English and Kiswahili. Separate shortcut cards reflow on narrow web layouts. Updated shared skeletons and matched the desktop Home and inbox placeholders to their content. Member typecheck and 90 component tests passed. Chrome used fixture data to check nine widths from 320 to 1440 px, search dismissal, Home greetings and loading, and shortcut reflow. |
| 4 December 2026 | Merge main into the UI branch | Kept the redesigned Home, Opportunities and Messages layouts and brought in cached reads, staff conversations and verification photo checks. The Vercel rewrite preserves both brand and photo-check assets. Authentication clears cached member data on account changes. |
| 5 December 2026 | Add the first web motion pass | Added the Welcome entrance, Search panel transition and drifting startup glows. Member typecheck and 20 shell and motion tests passed. Chrome checked Welcome and Search at 390 and 1440 px with standard and reduced motion, using a shell fixture for Search. The startup markup passed checks for glow movement, reduced motion and removal after startup. |
| 5 December 2026 | Refine web sheet motion | Mobile filters and the other shared web sheets slide from the bottom with a coordinated backdrop fade. Exiting content becomes inert. Member typecheck and 70 component tests passed. A standalone Chrome fixture checked entrance, exit and reduced motion at phone width. |
| 5 December 2026 | Add verification receipt motion | The checkmark settles after a newly submitted application reaches Under review. The status stays readable throughout and revisits show a still checkmark. Member typecheck and 35 registration tests passed. Standalone Chrome checked the CSS timing and reduced-motion behavior without a preview server. |
| 5 December 2026 | Extend press feedback across member web | Shared links, buttons, and selection controls use a short press and release transition. Focus indicators and disabled states remain immediate. The selected form, navigation, and public-entry tests passed. |
