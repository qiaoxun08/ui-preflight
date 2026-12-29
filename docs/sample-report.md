# ui-preflight report

- **Target:** `examples/broken.html`
- **Viewports:** `390px`
- **Result:** FAIL (6 errors, 2 warnings)

| # | Level | Width | Rule | Selector | Finding | Fix Hint |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | error | 390px | `horizontal-overflow` | `button` | Element extends 130px past viewport right edge. | Set min-width: 0 on flex/grid children, add flex-wrap: wrap on button rows, or clip decorative shapes. |
| 2 | warn | 390px | `text-truncation` | `button.clipped-btn` | Control label "立即导出完整报表" is clipped (116x38 inside 100x38). | Avoid fixed widths/heights on action labels; prefer padding and min-width so CJK and bilingual text fits. |
| 3 | error | 390px | `anchor-occlusion` | `#pricing` | Sticky element "header" covers top 59px of anchor #pricing. | Add scroll-margin-top: 70px; on #pricing. |
| 4 | error | 390px | `contrast-ratio` | `p.low-contrast` | Text "AI-generated subtitle with low c" contrast is 2.27:1 (WCAG AA requires 4.5:1). | Adjust color rgb(156, 163, 175) for stronger contrast against its effective background. |
| 5 | error | 390px | `keyboard-focus` | `button.icon-only-bad` | Interactive control has no accessible name. | Add visible text or an aria-label attribute describing the action. |
| 6 | error | 390px | `keyboard-focus` | `button` | Focused element has no visible outline or focus shadow (outline: none 3px). | Remove outline: none or add a high-contrast :focus-visible outline/ring. |
| 7 | error | 390px | `keyboard-focus` | `button.icon-only-bad` | Focused element has no visible outline or focus shadow (outline: none 3px). | Remove outline: none or add a high-contrast :focus-visible outline/ring. |
| 8 | warn | 390px | `reduced-motion` | `span.spin-badge` | Animation "pulse" (1200ms) still runs under prefers-reduced-motion: reduce. | Add @media (prefers-reduced-motion: reduce) { animation: none; } for this element. |
