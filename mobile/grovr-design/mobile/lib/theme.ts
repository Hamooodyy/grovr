/**
 * Grovr design tokens. Drop-in replacement for the old lib/theme.ts:
 * every old export name still exists, so nothing breaks while you migrate.
 *
 * In new code use `role`, `text`, `space` and `radii`. Never a raw hex.
 */

// ── Palette (unchanged) ──

export const colors = {
  bg: "#f5ead8",
  surface: "#ebddc5",
  text: "#201e1d",
  divider: "rgba(32, 30, 29, 0.16)",

  accent: {
    DEFAULT: "#c67139",
    100: "#fff2eb",
    200: "#ffe1d0",
    300: "#ffc6a5",
    400: "#f6a06b",
    500: "#d67f48",
    600: "#b2622d",
    700: "#8c491a",
    800: "#643312",
    900: "#402310",
  },

  cta: {
    DEFAULT: "#3d5a3e",
    pressed: "#2e452f",
    100: "#e8f0e8",
    200: "#c8d9c9",
    300: "#a3bea5",
    700: "#2e452f",
    800: "#1f3020",
    900: "#142014",
  },

  accent2: {
    DEFAULT: "#7a8a5e",
    100: "#f0fae1",
    200: "#e1eecc",
    300: "#ccdbb2",
    400: "#aebf92",
    500: "#8fa073",
    600: "#728157",
    700: "#56633f",
    800: "#3d472b",
    900: "#272e1b",
  },

  neutral: {
    100: "#f9f4ed",
    200: "#eee7db",
    300: "#dcd3c4",
    400: "#c0b6a5",
    500: "#a19786",
    600: "#82796a",
    700: "#645c50",
    800: "#474238",
    900: "#2e2b25",
  },
} as const;

// ── Roles: what each color is for ──

export const role = {
  page: colors.bg, // every background
  paper: colors.neutral[100], // inputs, secondary buttons, chips, tiles
  sand: colors.surface, // back and close buttons, pressed rows, user messages
  outline: colors.neutral[600], // border of anything you can press or type in (3:1). Never text
  ink: colors.text, // main text
  muted: colors.neutral[700], // secondary text: the lightest grey allowed for words
  line: colors.divider, // hairlines between rows. Never a control border
  green: colors.cta.DEFAULT, // primary action, selection, top pick
  greenPressed: colors.cta.pressed,
  mist: colors.cta[200], // secondary text on green or night
  clay: colors.accent[700], // use soon, missing, errors, destructive
  sage: colors.accent2[700], // fresh, you have it
  night: colors.cta[800], // Cook mode steps, cooking bar
  nightLine: "rgba(245, 234, 216, 0.2)", // hairline on night or green
  nightTrack: "rgba(245, 234, 216, 0.28)", // unfilled tally or progress on night or green
  track: colors.neutral[300], // unfilled progress
  faint: colors.neutral[400], // unfilled tally, sheet handle
  toast: colors.neutral[900],
  scrim: "rgba(32, 30, 29, 0.45)", // behind sheets
} as const;

// ── Space: 4 point scale ──

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 6: 24, 8: 32, 12: 48 } as const;

// ── Corners ──

export const radii = {
  check: 6, // checkbox
  control: 12, // buttons, inputs, chips, tiles, toast
  card: 16, // cards, photos, cooking bar
  sheet: 24, // top of a bottom sheet
  round: 999, // icon buttons and radios only
  /** @deprecated use control */ sm: 12,
  /** @deprecated use card */ md: 16,
  /** @deprecated use sheet */ lg: 24,
  /** @deprecated use control. Pills are gone */ pill: 12,
} as const;

// ── Shadow: the cooking bar only. Buttons get their depth from a lip, see Button ──

const float = {
  shadowColor: colors.neutral[900],
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.22,
  shadowRadius: 24,
  elevation: 8,
} as const;
const none = {} as const;

export const shadows = {
  float,
  /** @deprecated cards are flat */ sm: none,
  /** @deprecated cards are flat */ md: none,
  /** @deprecated use float */ lg: float,
} as const;

// ── Type: one family, three weights ──
// Weight comes from the family name. Never set fontWeight.

export const fonts = {
  regular: "InstrumentSans_400Regular",
  medium: "InstrumentSans_500Medium",
  semibold: "InstrumentSans_600SemiBold",
  /** @deprecated use medium */ heading: "InstrumentSans_500Medium",
  /** @deprecated use regular */ body: "InstrumentSans_400Regular",
  /** @deprecated use semibold */ bodySemiBold: "InstrumentSans_600SemiBold",
  /** @deprecated use semibold */ bodyBold: "InstrumentSans_600SemiBold",
} as const;

export const text = {
  hero: { fontFamily: fonts.medium, fontSize: 48, lineHeight: 50, letterSpacing: -1.6 }, // Welcome only
  display: { fontFamily: fonts.medium, fontSize: 34, lineHeight: 38, letterSpacing: -0.8 },
  title: { fontFamily: fonts.medium, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  step: { fontFamily: fonts.regular, fontSize: 28, lineHeight: 38, letterSpacing: -0.3 }, // Cook mode only
  heading: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  label: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22 },
  strong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  smallMedium: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21 }, // chips, toasts
  smallStrong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21 },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 }, // tab bar only
} as const;

/** @deprecated old names, mapped to the new scale. Use `text`. */
export const type = {
  h1: text.display,
  h2: text.display,
  h3: text.title,
  h4: text.heading,
  h5: text.strong,
  cardTitle: text.heading,
  cardTitleLg: text.heading,
  cardTitleMd: text.heading,
  body: text.body,
  bodySm: text.body,
  secondary: text.small,
  label: text.heading, // section labels are headings now, never capitals
  meta: text.small,
  tabLabel: text.caption,
} as const;

// ── Layout ──

export const layout = {
  screenTop: 64, // top of content, clear of the status bar
  screenGutter: 24,
  onboardingGutter: 24,
  footerBottom: 40, // clear of the home indicator
  tabBarHeight: 88,
  minTapTarget: 44,
  rowHeight: 56,
  rowHeightTwoLine: 68,
  optionRowHeight: 56,
  ctaHeight: 54,
} as const;

// ── Icons (lucide-react-native) ──

export const icons = { size: 22, stroke: 1.6, strokeActive: 2 } as const;

// ── Motion, in ms. Skip all of it when useReducedMotion() is true ──

export const motion = {
  press: 90,
  tallyStroke: 50, // stagger
  shelfItem: 140, // stagger, logo loader
  check: 120,
  strike: 250,
  enter: 280, // sheets, step slides
  exit: 200,
  pulse: 1200, // finished timer
  toast: 4000, // how long it stays
} as const;
