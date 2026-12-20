# Design specification

Use the lowercase wordmark **queueless.** and the tagline **Less waiting. More living.** The visual tone is warm and playful. Use the live queue itself to show movement and personality. Prefer flat surfaces, modest borders, quiet motion and generous spacing. Keep text tied to actions, instructions or status. Use Lucide icons at consistent stroke widths and pair unfamiliar icons with labels.

## Tokens

Expose CSS custom properties with semantic names and map them into Tailwind utilities. Default to light mode until the visitor makes a choice. The horizontal header switch slides left for light and right for dark, with reduced motion support. Store the explicit choice on the device and apply it on first paint. Use indigo to highlight queue position and teal to highlight arrival estimates, including the Smart Arrival preview box.

| Token | Light | Dark | Intended use |
| --- | --- | --- | --- |
| `background` | `#FDFBF7` | `#151311` | Page background |
| `surface` | `#FFFFFF` | `#24201D` | Cards and controls |
| `surface-secondary` | `#FFF5E9` | `#302923` | Grouped and selected areas |
| `accent` | `#FF7849` | `#FF7849` | Primary fills and brand accents |
| `accent-soft` | `#FFD9B5` | `#493024` | Soft highlights |
| `text` | `#292524` | `#FFF7ED` | Primary copy |
| `text-secondary` | `#78716C` | `#A8A29E` | Secondary copy on the page background and plain surface |
| `text-secondary-on-tint` | `#6B625D` | `#A8A29E` | Secondary copy on tinted surfaces |
| `border` | `#E7E0D8` | `#3D3630` | Decorative boundaries and separators |
| `on-accent` | `#292524` | `#151311` | Text on orange fills |
| `action-text` | `#9A3412` | `#FFAE8E` | Links and interactive text on neutral surfaces |
| `control-outline` | `#78716C` | `#A8A29E` | Input outlines and focus indicators where contrast is required |

- Use Plus Jakarta Sans for headings, Inter for body and controls, and system sans-serif fallbacks. Start with 16/24 px body, 14/20 px supporting text, 20/28 px section headings and fluid 36–64 px landing headlines. Use tabular digits for tokens and wait times. Serve only used font weights and use fallback text during font load.
- Use a 4 px spacing base with common steps of 8, 12, 16, 24, 32 and 48 px. Use 12 px control, 20 px card and full pill radii. Add a subtle shadow selectively where elevation matters.
- Use 120–200 ms CSS transitions or transforms for buttons and status changes, and lightweight SVG where a visual needs it. Respect reduced motion and announce important status changes without relying on animation. Pair success, delay and error colours with distinct labels and icons. Verify their contrast in each theme.

## Responsive layout

| Viewport | Layout |
| --- | --- |
| 320–639 px | 16 px horizontal gutters. One column for cards and forms and vertical stacking for queue rows. A bottom action can be sticky if it clears safe areas and never covers focused content. |
| 640–1023 px | 24 px gutters. Two-column dashboard for related cards, with management controls allowed to span both columns. Use a collapsible business navigation panel. |
| 1024 px and up | 32 px gutters and a 1280 px content maximum for app content. Persistent business navigation and a 12-column dashboard grid. Place queue summary and quick actions above smaller metrics cards. Keep customer tickets centred at up to 480 px. |
| QueueCast | Viewport-filling canvas that scales the token from handheld portrait to landscape TV. Keep padding around edges and fit long token numbers without clipping. |

Keep DOM and keyboard order aligned with visual priority across grid layouts. Use compact lists for small screens and retain the same actions at all sizes.

## Screen inventory

| Screen and route | Content and actions | Key states |
| --- | --- | --- |
| Landing `/` | Wordmark, tagline, interactive demo CTA, five-feature bento, queue comparison, three-step guide, industry use cases, FAQ and footer. | Responsive menu, horizontal light and dark switch, light theme by default. |
| Interactive demo `/#demo`, `/demo` | Label as a simulation. Join, advance simulated service, view the customer ticket or business queue, and reset. Each page runs an independent instance. | Ready, waiting, called, in service, complete. |
| Login `/login`, registration `/register` | Email and password, show password button and links between forms. Registration links to privacy and terms. | Validation, submitting, generic sign-in failure, success. |
| Privacy `/privacy`, terms `/terms` | Readable legal copy with revision date and support details once approved. | Public access. Production copy is a release gate. |
| Onboarding `/app/onboarding` | Business name and time zone, with explicit continue action. | First setup, validation and retry. Return to dashboard if setup exists. |
| Dashboard `/app` | Bento layout with queue statuses, active counts, recent summary and management shortcuts. | First queue CTA, loading, populated, retry. |
| Queue list `/app/queues` | Queue name, intake status, active count and link to manage. | Empty, populated, retry. |
| Queue creation `/app/queues/new` | Name and editable estimate, buffer and FlexTurn defaults. Show success and share actions on management screen. | Validation, saving, retry. |
| Live management `/app/queues/:queueId` | Intake controls, current token and stage, FIFO list, FlexTurn requests, QR and display links. Confirm close and missed turn. Keep slot controls beside the current token. | Open, paused, closed, empty, busy, stale, conflict. |
| Analytics `/app/analytics` | Queue filter, date range, issued totals, status counts and average wait to call. Explain date range and empty samples. | Loading, empty, populated, invalid range, retry. |
| Settings `/app/settings` | Business name, time zone, display theme and sign out. Queue-specific controls stay in live management. | Dirty form, saving, saved, retry. |
| Queue joining `/q/:joinCode` | Business and queue names, intake availability and a single join button. | Joining, already joined, paused, closed, unknown code, retry. |
| Live ticket `/t/:queueId/:ticketId` | Token, status, position, cancel action and Queue Pulse connection and delay cues. | Waiting, called, in service, terminal, stale, unavailable. |
| Smart Arrival on live ticket | Show the recommended window and its update time or head-over-now guidance. | Range, imminent, delayed, reconnecting. |
| FlexTurn on live ticket | Explain the effect and confirm before submitting. Show request result on the ticket. | Enabled, pending, approved, declined, voided. |
| Turn alert on live ticket | Prominent **It's your turn** message and the token. Announce once per observed transition or first load in `called`. | Called; service start replaces alert with **In service**. |
| Completion on live ticket | Completed, missed or cancelled message and a link to the queue. | Distinct terminal outcomes. |
| QueueCast `/cast/:castCode` | Large current token with stage, queue name, connection indicator and explicit full-screen control. Support viewport mode when browser full screen is unavailable. | Idle, called, serving, intake closed, reconnecting. |

## Accessibility and performance

- Target WCAG 2.2 AA. Verify 4.5:1 for normal text, 3:1 for large text and 3:1 for required control boundaries and meaningful graphics. Test actual adjacent colours in both themes. Reserve warm borders for decoration where contrast is insufficient. For focus on an orange fill, use `on-accent` where the ring meets the fill and verify it against the surrounding surface. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- Support keyboard navigation, visible focus, landmarks, labels, skip link, focus return from dialogs and form errors connected to inputs. Aim for 44 px touch targets, and verify reflow at 320 CSS px and enlarged text. Test forms and live ticket states with a screen reader.
- Use a polite live region for meaningful status changes and a separate assertive announcement for the called turn. Avoid announcing each timer tick or shifting focus on background updates. Keep a visible connection state and a retry action. QR sharing includes a copyable link with equivalent access.
- Prioritise usable first paint on mobile. Split owner screens and the demo by route or lazy boundary, reserve layout space for status widgets, and keep the ticket route light. Use largely typographic layouts and inline status icons so core flows remain usable on slower connections.
