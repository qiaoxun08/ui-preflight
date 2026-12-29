export const RULE_CATALOG = [
  {
    id: 'horizontal-overflow',
    severity: 'error',
    title: 'Horizontal viewport overflow',
    description: 'Detects visible elements extending past the viewport width while ignoring decorative art clipped by an ancestor overflow container.',
    fixHint: 'Allow flex/grid children to shrink (min-width: 0), wrap button rows (flex-wrap: wrap), or clip decorative layers with overflow: clip.',
  },
  {
    id: 'text-truncation',
    severity: 'warn',
    title: 'Action label truncation',
    description: 'Catches buttons, links, and tabs whose visible text (especially CJK or bilingual labels) overflows its box.',
    fixHint: 'Avoid fixed pixel widths on buttons/tabs; use min-width, padding, and natural wrapping or shorter copy.',
  },
  {
    id: 'anchor-occlusion',
    severity: 'error',
    title: 'Sticky header occluding anchor targets',
    description: 'Checks whether navigating to an in-page #anchor leaves the section heading hidden under a fixed or sticky header.',
    fixHint: 'Add scroll-margin-top >= sticky header height on anchor target elements.',
  },
  {
    id: 'contrast-ratio',
    severity: 'error',
    title: 'WCAG AA text contrast',
    description: 'Checks visible text against its effective composited background (4.5:1 normal, 3.0:1 large text).',
    fixHint: 'Darken light text or lighten dark backgrounds until WCAG AA contrast passes.',
  },
  {
    id: 'keyboard-focus',
    severity: 'error',
    title: 'Accessible names & visible Tab focus',
    description: 'Verifies interactive controls have accessible names and visibly change style when tabbed to.',
    fixHint: 'Add aria-label to icon-only controls and provide a clear :focus-visible outline when suppressing the browser default.',
  },
  {
    id: 'reduced-motion',
    severity: 'warn',
    title: 'Reduced motion preference ignored',
    description: 'Checks for active animations or long transitions still running under prefers-reduced-motion: reduce.',
    fixHint: 'Wrap animations/transitions in @media (prefers-reduced-motion: reduce) to pause or shorten motion.',
  },
];
