<!-- KIT-OWNED -->
# UI guidelines (apps)

Goal: without detailed design specs, the interface is logically grouped, consistent and fit for a client demo. Basis: Material 3 (Android/web) and Apple Human Interface Guidelines (iOS). Not applicable to project type `library`.

## Design tokens
- Source: `design/tokens/` in the W3C design tokens format (`$value`, `$type`).
  - `base.json` (kit): neutral palette, typography, spacing, radii, shadows, motion.
  - `brand.json` (project): client CI, overrides base values (primary color, font, logo reference).
- Two levels:
  - **Primitive values** (`color.blue.500`): use only inside token files.
  - **Semantic values** (`color.action.primary`, `color.surface.default`, `space.md`): only these in code, each with a light and a dark variant.
- Generation (walking skeleton): Style Dictionary produces the MUI theme (web), later Swift/Kotlin constants or the Expo theme (native).
- **Forbidden in component code:** hex/RGB values, pixel spacing, font sizes, radii, shadows as fixed numbers. Allowed: `theme.palette.*`, `theme.spacing(n)`, `theme.shape.*`, `theme.typography.*` or token constants.

## Dark mode
- From the start: every semantic value has a dark variant; the default follows the system, with a switch in the settings.
- No images/icons with a baked-in light background. Logo in a light and a dark variant (`design/ci/`).

## Breakpoints (Material window size classes)
| Class | Width | Device |
|---|---|---|
| compact | < 600 | smartphone (priority: **mobile first**) |
| medium | 600–839 | tablet portrait, small windows |
| expanded | ≥ 840 | tablet landscape, desktop |

## Translation mobile → desktop
| Pattern | compact | medium | expanded |
|---|---|---|---|
| Main navigation (≤ 5 destinations) | bottom navigation | navigation rail | navigation rail or permanent drawer |
| Main navigation (> 5 destinations) | drawer (modal) | drawer (modal) | permanent drawer |
| List → detail | two screens | two screens or split | list and detail side by side |
| Form dialog | full-screen dialog | dialog | dialog or side panel |
| Tabular data | card list | cards or compact table | table with sorting/filter |
| Filters | bottom sheet | bottom sheet / panel | permanent side panel |
| Primary action | FAB or fixed button at the bottom | FAB | button in the page header |
| Secondary actions | overflow menu (⋮) | overflow menu | visible buttons in the toolbar |

**`desktop_enhancement`:** features that do more on large screens (multi-select, drag & drop, keyboard shortcuts, preview panels, multi-column dashboards). Mark them in the ticket; mobile must have a simpler, complete variant.

## Page templates
Screens are built from templates, not designed freely:
- `AppShell`: navigation per breakpoint, page header, content area, snackbar area
- `ListPage`: search/filter, list, empty state, primary action
- `DetailPage`: header with title and actions, sections
- `FormPage`: sections, labels, validation at the field, save/cancel fixed at the bottom (mobile) or in the header (desktop)
- `SettingsPage`: grouped lists
- `AuthPages`: sign-in, sign-up, forgot password, verification

## Rules for controls
- One clearly recognizable **primary action** per screen.
- **States** for every data view: loading (skeleton), empty (explanation + action), error (text + retry).
- **Touch targets** at least 48×48 dp (Android/web) or 44×44 pt (iOS).
- Forms: visible labels (no placeholders as labels), required fields marked, errors directly at the field, matching keyboard type (email, number).
- Destructive actions: confirmation or an undo snackbar.
- Contrast at least WCAG AA (4.5:1 for text) in light **and** dark.
- Keyboard operation and visible focus on web/desktop.
- Copy: short, verbs on buttons ("Save", not "OK"). UI copy is in the app's user language(s), which the spec defines.

## Client CI
If `design/ci/` contains material, transfer it into `brand.json` (colors, fonts, logo reference). If something is missing: use neutral base values and note it in `assumptions.md`. Check the CI primary color for contrast in light/dark; if insufficient, use derived tones and note it.
