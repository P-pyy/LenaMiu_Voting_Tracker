# Minimal Blush Design System

## Direction

Minimal Blush is minimal and elegant, cute but professional, and softly feminine without relying on pink as the dominant visual. Interfaces should feel clean, organized, responsive, and accessible. Keep approximately 75% white/off-white, 20% light blush, and 5% darker rose accents. Avoid bright pink and excessive gradients.

## Color Tokens

| Purpose         | Hex       | CSS variable                   |
| --------------- | --------- | ------------------------------ |
| Main background | `#FFF9FA` | `--color-main-background`      |
| White           | `#FFFFFF` | `--color-white`                |
| Soft blush      | `#F8E7EB` | `--color-soft-blush`           |
| Dusty pink      | `#E8BEC9` | `--color-dusty-pink`           |
| Primary button  | `#B98A98` | `--color-primary-button`       |
| Hover button    | `#A87887` | `--color-primary-button-hover` |
| Border          | `#F1E2E6` | `--color-border`               |
| Primary text    | `#493A40` | `--color-primary-text`         |
| Secondary text  | `#76666C` | `--color-secondary-text`       |
| Success         | `#4E9B78` | `--color-success`              |
| Warning         | `#D6A04B` | `--color-warning`              |

These tokens are declared as CSS variables and exposed to Tailwind through `@theme` in `src/styles/index.css`. Reuse them rather than introducing near-duplicate colors. Check text/background contrast for each actual use; do not assume every palette pairing meets WCAG contrast requirements.

## Typography

Use Plus Jakarta Sans or Inter, with a sans-serif fallback. Keep hierarchy clear and restrained; reserve large display type for genuinely prominent page headings. Use readable line lengths and do not rely on color alone to convey meaning.

## Components and Layout

- Use 12-16px card radii and subtle, low-contrast shadows.
- Maintain a consistent spacing scale and align related content.
- Prefer responsive CSS layouts that adapt to narrow screens without horizontal overflow.
- Use Lucide outline icons and pair unfamiliar icon-only controls with accessible names and tooltips.
- Use clear focus indicators, semantic HTML, keyboard-operable controls, and appropriately labeled form fields.
- Keep interactive targets comfortable to operate by touch.

## Buttons and States

Primary actions use the primary button token with a visible hover, focus, disabled, and loading state. Hover uses `#A87887`; never make hover the only indication that a control is interactive. Include text or an icon label where the action would otherwise be ambiguous.

## Accessibility and Review

Meet WCAG AA contrast requirements for text and controls where applicable. Verify keyboard navigation, focus visibility, semantic heading order, reduced-motion preferences when animation is introduced, and responsive behavior at mobile and desktop widths. Keep decoration quiet and avoid gradients that compete with content.

## LUMI Fantasy Portal

The team verification portal adds a separate fantasy presentation layer while preserving the existing Minimal Blush authority:

- Use `#FFF3FA` as the portal background, with `#FFFFFF`, `#FFDCEC`, `#F7BBD5`, `#E88BB8`, `#A84F7A`, `#DCCBFF`, and `#FFF0D9` as fantasy accents.
- Use `#633B52` for primary text and `#94758A` for secondary text.
- Keep the verification card as a white/translucent surface with a soft pink border and restrained shadow.
- Display LUMI as a separate real image asset rather than as a CSS character or flat background illustration.
- Place the primary mascot at `public/images/mascots/lumi-main.png`; optional companion and reference assets belong beside it.
- Keep decorative clouds, stars, castles, hearts, and ribbons behind the form. They must not overlap labels or controls.
- Keep mascot entrance and floating decorations slow and short. Disable or nearly eliminate them under `prefers-reduced-motion`.
- Maintain 44px or larger touch targets on mobile and visible focus for every control.

## Dashboard

The dashboard uses the same pale pink, lavender, cream, and rose palette while optimizing for repeated work:

- Keep the sidebar narrow and visually separated from the white table panel.
- Use the LenaMiu wordmark in the sidebar and LUMI as the single profile mascot.
- Place `dashboard-background.png` behind edge decoration rather than behind dense table text.
- Use compact summary cards, visible status labels, high-contrast rows, and restrained active-pink controls.
- Keep the account table in a nearly opaque panel and allow horizontal scrolling on small screens.
- On tablet, collapse sidebar labels and wrap platform summaries and filters.
- On mobile, use a collapsible sidebar, stack the two platform summaries, and horizontally scrollable table controls.
