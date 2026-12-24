# Grovr design system

The standard for every screen in Grovr. Keep this file in the repo as `DESIGN.md`. The package it came in also holds:

| Folder | What's in it |
|---|---|
| `design/png/` | A picture of every screen, at 2x. This is what the finished app should look like |
| `design/screens/` | The same screens as web pages, with exact sizes, colors, words and moving animations. Read the code for measurements; open one in a browser to watch it move. They are references: rebuild them in React Native, never ship the HTML |
| `mobile/` | `lib/theme.ts` and the components in section 13, ready to copy in |
| `design-assets/` | Logo files |

Screens are named by file throughout, so `CookDone` means `design/png/CookDone.png` and `design/screens/CookDone.html`. **If this file and a picture disagree, the picture wins.** If the web page and a component in `mobile/` disagree on animation, the component wins.
 When you ask an AI tool or a developer for a new screen, start with:

> Read DESIGN.md first. Build this screen only from its tokens and components, then run the checklist in section 10 before you finish.


## 1. The idea

Grovr should feel like a good cookbook left open on the counter: warm paper, confident type, a lot of air, and no decoration. Six rules do most of the work.

1. **Type and lines before boxes.** Lists sit directly on the page, split by hairlines. Boxes are for things you press.
2. **Buttons look like buttons.** A button has a fill or a border, and presses down when touched. A link is underlined. A row that opens something has a chevron. Nothing else is tappable.
3. **Color is information.** Green means go, or chosen. Clay means this needs attention. Sage means you have it. Nothing is colored to look nice.
4. **The tally is the signature.** One small stroke per ingredient, filled for the ones you have. It replaces count badges and tags.
5. **Plain words.** Sentence case, no emoji, no capitals for labels, no exclamation marks.
6. **The lights go down to cook.** Cook mode steps are the only dark screens in the app.

## 2. Color

The palette is unchanged. What changed is that each color now has one job. Use the role name in code, never the hex or the palette number.

| Role | Hex | Use it for | Never for |
|---|---|---|---|
| `page` | #f5ead8 | Every background, sheets, the tab bar | |
| `paper` | #f9f4ed | Inputs, secondary buttons, chips, tiles | Cards |
| `outline` | #82796a | Border of anything you can press or type in | Text |
| `sand` | #ebddc5 | Back and close buttons, pressed rows, the user's chat messages | Wrapping list rows |
| `ink` | #201e1d | Main text and icons | |
| `muted` | #645c50 | Secondary text, placeholders, inactive tabs | |
| `green` | #3d5a3e | Primary button, selected state, links, the top pick card | Outlines around things |
| `clay` | #8c491a | Use soon, missing, errors, destructive actions | Decoration |
| `sage` | #56633f | Fresh, you have it | Buttons |
| `night` | #1f3020 | Cook mode steps, the cooking bar | Any other screen |
| `mist` | #c8d9c9 | Secondary text on green or night | Fills |
| `track` / `faint` | #dcd3c4 / #c0b6a5 | Unfilled progress / unfilled tally, sheet handle | Text |
| `line` | ink at 16% | Hairlines between rows | Control borders (too faint) |

**Contrast.** All text meets 4.5:1 and every control border meets 3:1. `muted` is the lightest grey allowed for words (5.5:1 on the page). The old `neutral[500]` and `neutral[600]` text failed (3.6:1 at best), so don't use either for text. The bright terracotta `accent.DEFAULT` is 3:1, so text uses `clay`.

There is no red. Errors and Delete account use `clay`.

## 3. Type

**Instrument Sans, everywhere.** Three weights: 400, 500, 600. Hierarchy comes from size and space, not from bold.

| Style | Size / line | Weight | Use |
|---|---|---|---|
| `hero` | 48 / 50 | 500 | The Welcome screen only |
| `display` | 34 / 38 | 500 | The opening line of a screen: greeting, recipe name, chat prompt |
| `title` | 28 / 34 | 500 | Tab titles, onboarding questions, full-screen errors, method numbers |
| `step` | 28 / 38 | 400 | Cook mode instructions only |
| `heading` | 20 / 26 | 600 | Section headings, sheet titles, recipe names in lists, timers |
| `label` | 16 / 22 | 500 | Row names, tiles |
| `strong` | 16 / 22 | 600 | Buttons, the selected option |
| `body` | 16 / 24 | 400 | Sentences |
| `small` | 15 / 21 | 400 | Details. `smallMedium` for chips, `smallStrong` for links, field labels and status |
| `caption` | 12 / 16 | 500 | Tab bar labels only |

- One `display` or `title` per screen. The exception is onboarding, where each question is a `title`.
- Left-align everything except the centered moments in section 6, button labels, and a line of text directly above or below a footer button.
- Countdowns use `fontVariant: ["tabular-nums"]`.
- If a size you want isn't in the table, use the nearest one.

Install:

```bash
npx expo install @expo-google-fonts/instrument-sans
```

Then in `app/_layout.tsx` replace the Caprasimo and Figtree imports:

```tsx
import {
  useFonts,
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
} from "@expo-google-fonts/instrument-sans";

const [fontsLoaded] = useFonts({
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
});
```

## 4. Space, corners, icons, motion

**Space.** 4, 8, 12, 16, 24, 32, 48. The screen gutter is always 24. Leave 32 to 40 between sections and 12 from a heading to its content.

**Corners.** 6 for a checkbox, 12 for controls, 16 for cards and photos, 24 for the top of a sheet. Circles are only for icon buttons, radios and the Cook tab. No pills, except the tab bar itself.

**Shadow.** The cooking bar and the tab bar only. Buttons get depth from a 2-point lip instead.

**Icons.** `lucide-react-native`, stroke 1.6, or 2 for the selected tab. Sizes 18, 20, 22 or 24. Outline only. Never an icon inside a tinted circle beside text. Never a typed character (←, ✕, ✓) as an icon. No sparkles for AI.

### Logo

| Version | Use |
|---|---|
| Stocked shelf (`logo`) | 48 and larger: launch, sign in and the rest of auth, welcome, loading, chat, kitchen updated |
| Empty shelf (`mark`) | Under 48, where the jars would blur: Home header, Grovr's name above a chat reply |
| Cream mark (`mark-cream`) | On green: the Cook tab |

Keep clear space of a quarter of its width. Don't recolor it, box it, or use it as a bullet or decoration. Once per screen, besides the tab bar.

**Position.** The main logo is 112 and centered across, with its top 176 from the top of the screen (the physical edge, not the safe area). It's identical on sign in, sign up, verify, reset password (3), Couldn't connect, Welcome, Setting up, Cook loading, Ask Grovr and Cook mode done, so it never jumps as screens change. Three exceptions:

- **Launch**: 220, in the exact center of the screen
- **Cook mode done**: starts in that place, then slides left to sit beside the check
- **Ask while cooking**: inside a sheet, so it's centered near the top of the sheet

### Motion

Movement has to tell people something. Use the `motion` values in the theme, and skip all of it when `useReducedMotion()` from Reanimated is true.

| Where | What moves | Why |
|---|---|---|
| Launch, setting up, finding recipes | The logo's shelves stock themselves, one item every 140 ms, repeating every 3.6 s | Makes a long wait worth watching |
| Welcome | Each grocery drops onto its shelf with a small bounce, 250 ms apart, then they lift off one by one. Repeats every 5 s | A lively first hello, and it explains the product |
| Reading the onboarding photos | A check pops onto each photo as it's read, and the line fills | Three waits feel like one |
| Recipe cards appearing | The tally fills, 50 ms a stroke | Shows how close you already are |
| Every button | Presses 2 down in 90 ms, with a light haptic | Confirms the touch at once |
| My list | Box fills, then the line draws through | A small reward that keeps people going |
| Tab bar and in-screen tabs | The selected marker (tab bar) or underline (tabs) slides to the new tab in 220 ms; the underline takes the new tab's width. The content switches at once | Shows where you went |
| Cook mode steps | Slide in the direction of travel, 280 ms | You know which way you went without reading |
| Cook mode done | Logo starts centered and fills, slides left at 1.3 s, green check pops at 1.8 s and draws itself at 2.1 s, then goes Home at 4.2 s | A clear, happy ending |
| Chat opening | Shelves fill once, then the bubble and tiles rise | Grovr feels present |
| Timer finished | Pulses until dismissed, with sound and vibration | The one thing allowed to nag |
| Sheets | Rise in 280 ms, leave in 200 | The screen is still there underneath |
| Toasts | Fade in, stay 4 seconds | It worked, without stopping you |

How to build each one (the app already uses Reanimated, `expo-haptics` and lucide, which needs `react-native-svg`; run `npx expo install react-native-svg` if it isn't listed in `package.json`):

| Animation | How |
|---|---|
| Shelves stocking | `<GrovrLogo animate="loop" />` for loading, `"once"` for chat. File provided |
| Welcome groceries | `<GrovrLogo animate="welcome" />`. File provided |
| Onboarding photo checks | `<ScanPhotos />`. File provided |
| Cook mode done | `<CookDone />`. File provided |
| Tally | `<Tally />`. File provided |
| Button press | `<Button />`, file provided. Add `Haptics.impactAsync(Light)` in its `onPress` |
| Check and strike | In the My list row: `withTiming` the mark's fill over 120 ms, then a 1.5-point line's `scaleX` from 0 to 1 over 250 ms, `transformOrigin: "left"` |
| Step slide | Already there: the paged `FlatList` in Cook mode. Keep it |
| Timer pulse | `withRepeat(withTiming(0.72, { duration: 600 }), -1, true)` on opacity, plus `Haptics.notificationAsync(Warning)` when it ends. Sound needs `expo-audio` and a sound file, which the app doesn't have yet |
| Sheets | Already there: `Modal animationType="slide"`. Fade the scrim separately so it doesn't slide |
| Toast | Already there. Change `duration` to 4000 |
| Chat bubble and tiles | `FadeInDown.duration(280)`, with the tiles at `.delay(120)` |

**Wiring up `CookDone` in `cook-mode.tsx`.** Delete the 1.4 second `setTimeout` in `complete()`, and replace the `doneMessage` screen with:

```tsx
if (doneMessage) {
  return (
    <CookDone
      message={doneMessage}
      onFinished={() => {
        router.replace("/(tabs)");
        endCook();
      }}
    />
  );
}
```

**Launch.** The logo is 220, centered. Set `LOGO_SIZE` in `BrandedLoader` to 220 and `imageWidth` for `expo-splash-screen` in `app.json` to 220 as well, or the logo will jump when the app takes over. (The splash change needs a new native build, not just a reload.) Keep `BrandedLoader`'s first 600 ms still, then switch to `<GrovrLogo size={220} animate="loop" />` in place of the pulse.

Keep still: scrolling lists, the content of a tab switch, forms, and anything decorative.

## 5. Components

Reuse before you invent. If none fits, change the component here first, then use it everywhere.

### Button
| Variant | Look | When |
|---|---|---|
| `primary` | Green, cream text, darker lip | The main action. One per decision, so a list of recipes can have one each |
| `secondary` | Paper, outline, lip | A real alternative: Choose from library, Build shopping list |
| `quiet` | Outline only | Cancel, Skip |
| `danger` | Clay outline and text | Delete account |
| `cream` / `dark` | Cream fill / cream outline | On green or night only |

- 54 tall, or 44 with `compact`. Add more on a checked list row is drawn 36 tall with `hitSlop` to 44.
- Four states: default, pressed (moves down 2, darkens), disabled (45% opacity), busy (disabled, and the label changes to "Saving...").
- Use an icon and a word, as in Scan and Add. An icon alone is only for back, close, thumbs, plus and minus.
- The main action stays on screen. On long pages such as Recipe detail it goes in a fixed footer.
- An underlined green link is only for See all, Forgot password, Sign in and Mark as cooked.

### Recipe
- **Top pick.** The first pick on Home is a green card: 16 corners, 24 padding, mist "Uses your…" line, `title` name, tally, full-width cream Let's cook. One per app.
- **Recipe row.** Everywhere else. 20 above, 10 below, hairline under. In order: optional clay "Uses your spinach, use today", `heading` name, `small` muted meta, then one line with the tally, the count in words, and a compact Let's cook button. With thumbs, the buttons get their own line. In chat, a chevron replaces the button.
- Count wording: "Have 7 of 9", or "Have all 8" in sage. Short enough to share a line with the button.

### Tally
4 wide, 16 tall, 3 apart. 20 tall on the green card. Always with the count in words, because it is hidden from screen readers.

### Row
Hairline below, nothing around it. 56 tall, 52 for ingredients, 60 on My list, 68 with a second line. If tapping opens something, it ends in a chevron. The first row has a hairline above unless it sits under tabs. Status is a **word on the right**, never a badge:

| Status | Word | Style |
|---|---|---|
| urgent | Use today | clay, 600 |
| use_soon | Use soon | clay, 600 |
| fresh | Fresh | sage, 400 |
| expired | Expired | muted, 400 |

Ingredient rows put the quantity in a 72-wide column on the **left**, as a cookbook does, then the name. A sage check on the right means you have it.

### Choosing
| Control | When |
|---|---|
| Row with circle | One answer, longer labels |
| Row with square | Several answers, longer labels |
| Tiles (2 columns, 60 tall) | One answer from two to four short labels |
| Chips (44 tall) | Several answers from a longer set, or a filter |

Selected tiles and chips are solid green with cream text. Unselected ones are paper with an outline. Removable chips are sand with an X.

### Tabs
Words on a hairline, with a 2-point ink underline on the selected one that slides between tabs. This is the only tab style. If a tab needs a second level, put chips under it, as in Cookbook.

### Input
52 tall, paper fill, outline border, 12 corners, 16 padding. The label sits above in `smallStrong`; a placeholder is an example, never the label. Focused: green border. Error: clay `small` text 8 below.

### Sheet
Page color, 24 top corners, 24 gutter, 12 above, 40 below, 36×4 handle, scrim behind. `heading` title, content, then a primary button with a quiet one 10 under it. When both choices are real, as in Just bought / Bought and cooked, use primary and secondary.

### Chat
Ask Grovr and the Cook mode chat use one flow.

**Opening.** The full logo at 112, centered, shelves filling once. Grovr speaks first, in a paper bubble with a hairline (`heading` size, weight 500). Under it, tappable tiles of what matters right now, 64 tall, name over detail:

| Chat | Grovr says | Tiles | Tapping writes |
|---|---|---|---|
| Ask Grovr | "Hi Maya. You've got some food to use up. What should we cook with?" | Food to use soon, with days left in clay | "Use spinach and chicken thighs" |
| Cook mode | "Missing anything for this step? Tap it and I'll find a swap." | This step's ingredients, with amounts | "I'm missing chicken stock" |

If there's nothing to show (no food to use soon, or no ingredients in this step), hide the tiles and have Grovr ask "What are you in the mood for?" or "What can I help with?"

Tiles toggle and can be combined. They fill in the message box and never send on their own. Typing takes over from the tiles.

**Bottom.** Suggestions as 44-tall secondary buttons, wrapping, which send at once: Under 20 minutes, Surprise me, Dinner for a crowd; in Cook mode, How do I know it's done? and What should it look like? Then the message box, a 52 square send button (sand when empty, green with text), and "AI can make mistakes. Check labels for allergies."

**Replies.** The user's message is a sand bubble, right-aligned, up to 82% wide. Grovr's reply is plain text under the small mark and name. Recipes are recipe rows. A swap is a sand card with the old ingredient struck through and a Use this button, which becomes "Swapped for this cook" with a check.

### Photos

The only photos in the app are ones customers take of their own kitchen. **Recipes have no photos, so don't add any.**

A grey box labeled "Your photo", "Fridge", "Pantry" or "Spice rack" in the pictures is a stand-in. Build it as a real `Image`, and never draw the label or the grey box:

| Screen | Size | Show |
|---|---|---|
| `ScanProgress` | 270 × 360 | The photo just taken (`photoUri`) |
| `ScanError` | 150 × 200 | The same photo, so they can see what went wrong |
| `OnbScanProgress` | 104 × 138 each | The fridge, pantry and spice rack photos, left to right. Skipped spots leave no gap |
| `OnbScanError` | 150 × 200 | The photo that had no food in it |

```tsx
<Image
  source={{ uri: photoUri }}
  style={{ width: 270, height: 360, borderRadius: radii.card, backgroundColor: role.track }}
  resizeMode="cover"
/>
```

`backgroundColor` is only what shows for the instant before the photo loads. In the web pages these boxes carry `data-picture-slot`.

### Progress
Known number of steps: segments, 3 tall (onboarding, Cook mode). Unknown: one line, 3 tall, with a sentence saying what's happening.

### Tab bar
A floating bar: 68 tall, fully rounded ends, 16 from the screen edges, sitting just above the home indicator. Page color, hairline outline, soft shadow. Home, My kitchen (`Refrigerator`), Cook, My list (`ShoppingBasket`), Profile. Cook is a 60 green circle with the cream mark, rising about 24 above the bar's top edge. Selected is green with a heavier icon and label, plus a 28 × 3 green marker on the bar's bottom edge below it that slides between tabs; Cook gets no marker, since its circle already stands out. Nothing behind the selected tab. Leave 48 under the last thing on the page so nothing hides behind it.

### Cooking bar and toast
Cooking bar: night, 16 corners, 64 tall, 16 from the edges, above the tab bar. Toast: ink, 12 corners, 20 side padding.

## 6. Screen patterns

**Tab screen.** 64 from the top, `title` on its own, compact labeled buttons on the right, then tabs or content. Every tab has a title.

**Pushed screen.** A 44 sand circle with a chevron, 24 of space, then `display`. The main action is in a footer 40 from the bottom.

**No subtitles.** A title or question stands alone. Don't add an explainer, tagline or item count under it. If a line is truly needed (an error, a recipe's description, where a code was sent), it's one sentence. Never drop a safety note to save space.

**Centered moments.** Logo or photo centered, with the heading and any sentence centered under it: launch, all of auth, Welcome, loading, Couldn't connect, No food spotted, Reading the photos and Kitchen updated. Fields, rows and buttons under them stay full width, with left-aligned labels. Everything else is left-aligned.

**Empty.** Left-aligned, vertically centered: a `heading` that says what's missing, one sentence on how to fix it, one button. No illustration, no icon in a circle. Put the thing that fills it first.

**Home.** The top pick comes first and its Let's cook button must be visible without scrolling.

**Error.** With a logo or photo (Couldn't connect, No food spotted), centered. Without one (Home, offline), the same shape as empty. Say what happened and what to do next.

**Loading.** Full screen: a sentence and a progress line. In a section: a spinner and a sentence.

**Cook mode.** Prep is on the page. Starting the steps switches to night. Finishing returns to the page, and `CookDone` then goes Home by itself. On night: the step in `step`, timers on green, Back outlined, and Next in `cream`, twice as wide as Back.

## 7. Flows

### Onboarding

```
Sign up > Verify > Welcome > Household > Food > Cooking > Fridge > Pantry > Spice rack > Reading > Review > Setting up > Home
                             step 1      step 2  step 3     step 4    step 5   step 6      (stays at 6 of 6)
```

The header counts **6 steps**: pass `total={6}` to `StepHeader`, and restyle it to a chevron, "Step 4 of 6" and `<Segments />`.

Build the scan as one new route, `app/(onboarding)/scan.tsx`, that holds its own state (photo URIs, results, current spot). Keep the photos in state, not in route params. `cooking-preferences` goes to it in place of `ready`, with the same params, and it passes those params on to `ready` untouched. Reuse `pickPhoto`, `preparePhoto`, `scanKitchenPhoto` and `addPantryItemsBulk` from the kitchen scan.

| Screen | What happens |
|---|---|
| `OnbScan`, `OnbPantry`, `OnbSpice` | Take a photo or Choose from library keeps the photo and moves to the next spot. Skip moves on with none. Earlier photos are listed as "Fridge photo added" with a Retake link, which returns to where they were. Nothing is sent yet |
| `OnbScanProgress` | Send every photo at once and show `<ScanPhotos />`, marking each `done` as its result arrives. Moves on by itself. If all three were skipped, go straight to `ready` |
| `OnbScanError` | Only when a photo fails. Names the spot. Retake returns to that spot and then re-sends only that photo. "Continue without it" goes to Review with the rest, or to `ready` if there's nothing to review. For a connection failure use the same layout with the app's existing "Couldn't analyze that photo" words, and offer Try again |
| `OnbScanReview` | One review of everything. Unsure items first, then Fridge, Pantry and Spice rack, grouped by the `category` the server returns. Merge the same item found in two photos |
| `OnbScanItem` | Add something we missed |
| `Ready` | Review's Add button saves the items, **then** goes to `ready`, which saves preferences and opens Home as it does today. If saving the items fails, stay on Review and show the existing alert |

Back from Pantry or Spice rack returns to the previous spot and keeps its photo. Back from Review asks before discarding.

**Not decided yet: the scan limit.** The server allows 3 scans a day, which these three photos would use up. Until that's decided, change nothing on the server. If `limit_reached` comes back, treat that photo as skipped and carry on with the rest.

### Cooking

```
Recipe detail > Let's cook > Prep > (Did you buy these?) > Steps > Nice work > Kitchen updated > Home
```

Ask about this step opens the Cook mode chat as a sheet over any step.

### Adding food later

```
My kitchen > Scan > Reading > Review > My kitchen
```
No food spotted replaces Review when there's nothing to show.

## 8. Words

- Sentence case everywhere, including dates ("Tuesday, December 8", not capitals).
- Buttons say what happens: "Add 2 missing to list", not "Submit".
- No exclamation marks. "All done", "Nice work", "Time's up".
- Use a middle dot between facts: "35 min · Easy · 2 servings". One line only.
- Say it once. If the heading says "You'll need to buy", the rows don't repeat "Buy".

## 9. Never

- Pills: fully rounded rows, inputs, buttons or tags
- A box around every list row
- Green outlines around inputs, cards or bars
- Colored badges for status or counts
- Numbers in circles
- Emoji, sparkles, or typed arrows as icons
- Capitals with wide letter spacing
- A button that is only colored text
- Two filled green buttons for the same decision
- A second typeface, or a fourth weight
- A raw hex, or a size that isn't in the tokens

## 10. Checklist for every new screen

- [ ] One `display` or `title`, with no subtitle. Left-aligned, unless it's a centered moment
- [ ] A 112 logo has its top 176 from the top of the screen
- [ ] Grey stand-in boxes are real photos, with no label
- [ ] The main action is visible without scrolling
- [ ] Cover the words: can you still tell what's a button?
- [ ] Every color is a role, and every clay or sage word carries meaning
- [ ] Every text style comes from `text`
- [ ] Gutter is 24 and all spacing is on the scale
- [ ] Lists are rows on the page, not cards
- [ ] Every tap target is at least 44
- [ ] Icon-only buttons have an `accessibilityLabel`
- [ ] Works with Reduce Motion on and at the largest text size
- [ ] Empty, loading and error states exist
- [ ] Nothing from section 9
- [ ] Squint test: one thing stands out, and it's the right thing

## 11. Moving the app over

Do it in this order. The new theme keeps every old export name, so each step leaves the app running.

1. **Theme and font.** Replace `lib/theme.ts` with section 12 and load Instrument Sans. Most of the app changes at once.
2. **Shared components.** Add or replace the files in section 13, then restyle the rest to section 5.
3. **Screens.** One at a time, using the table below.
4. **Clean up.** Search for `@deprecated` names, `#b91c1c`, `rgba(0,0,0`, `borderWidth: 1.5` and `textTransform`, and remove what's left.

| Code | What changes | Pictures in `design/png/` |
|---|---|---|
| `_layout.tsx` (root), `BrandedLoader` | New font. 220 logo. Centered error with the logo | Launch, Offline |
| `sign-in`, `sign-up`, `forgot-password` | Logo and heading centered; labels above fields; errors in clay; sign-up leads with the benefit | SignIn, SignUp, Verify, Forgot, ForgotCode, ForgotNew |
| `welcome` | Animated logo, 48-point headline; numbered circles become checks | Welcome |
| `household`, `cooking-preferences`, `StepHeader` | Chevron, 6 segments, tiles, rows with `Mark` | Household, Cooking |
| `food-preferences` | Same header, square chips, sand removable chips | Food |
| `(onboarding)/scan` (new) | Fridge, pantry, spice rack, then one review. See section 7 | OnbScan, OnbPantry, OnbSpice, OnbScanProgress, OnbScanError, OnbScanReview, OnbScanItem |
| `ready` | Animated logo and a progress line in place of the spinner | Ready |
| `(tabs)/_layout` | No active pill, lower Cook button, new icons, cooking bar | KitchenCooking, and any tab |
| `index` | Logo in header, green top pick first, then ask, Use soon as rows, running low as a sentence | Main, HomeBare, HomeError |
| `pantry` | Gains a title; labeled Scan and Add; underline tabs; rows with chevrons | Kitchen, KitchenEmpty, KitchenAdd, KitchenEdit |
| `recipes` | Gains a title; underline tabs, then chips for Saved and Cooked; recipe rows | Cook, CookLoading, Cookbook, CookbookEmpty, Dislike |
| `shop` | Gains a title; square checkbox; quantity on the right | List, ListEmpty, ListAdd, ListExtra, ListDone |
| `profile` | Gains a title; same controls as onboarding | Profile |
| `recipe-detail` | Facts in three columns, cookbook-style ingredients, large method numbers, fixed footer | Recipe (first view), RecipeFull (scrolled) |
| `recipe-chat` | New opening (Grovr first, tiles, suggestions by the box), sand bubbles, recipe rows | Ask, AskReply, AskLimit |
| `cook-mode`, `CookAskSheet` | Dark steps; new chat opening; `CookDone` ending; ratings as three tiles with icons in place of emoji | CookPrep, CookBought, CookStep, CookTimer, CookAsk, CookAskReply, CookFinish, CookDislike, CookDone |
| `kitchen-scan` | Tips as plain rows; guesses as rows with Keep, Edit and Remove | Scan, ScanProgress, ScanReview, ScanItem, ScanError |

`Foundations`, `Components` and `Motion` in the same folder are the design system itself.

**How to read the pictures.** Each is 390 points wide, so 1 point is 2 pixels. A picture taller than 844 points is a whole scrolling page: the header scrolls, and the footer or tab bar is fixed to the bottom. "Maya", the recipes and the food are sample data, so keep wiring the app's real data.

### Behavior that stays as it is

Apart from the onboarding scan and the Cook mode ending, routes, swipe actions, haptics, alerts and limits are untouched. Swipe Remove becomes clay and swipe Refresh sand with ink text, both with square corners so they sit flush with the row.

## 12. `lib/theme.ts`

Replace the whole file.

```ts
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

// ── Shadow: the cooking bar and the tab bar only. Buttons get their depth from a lip, see Button ──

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
  tabBarHeight: 102, // 68 pill + 34 home indicator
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
```

## 13. Component code

`components/GrovrLogo.tsx` is in the package rather than here, because it holds the logo artwork.

### `components/Button.tsx`

Replaces the current file. Existing calls keep working; `ghost` is the old name for `quiet`.

```tsx
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import { layout, radii, role, space, text } from "../lib/theme";

type Variant = "primary" | "secondary" | "quiet" | "danger" | "cream" | "dark" | "ghost";

interface ButtonProps {
  title: string;
  onPress: () => void;
  /** primary: the main action. secondary: an alternative. quiet: Cancel and Skip. cream and dark: on green or night only. */
  variant?: Variant;
  /** 44 tall, for use inside a list or card */
  compact?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** edge: the darker lip along the bottom that the button presses down into */
const look: Record<Variant, { bg: string; pressed: string; fg: string; border: string; edge: string | null }> = {
  primary: { bg: role.green, pressed: role.greenPressed, fg: role.page, border: role.green, edge: role.greenPressed },
  secondary: { bg: role.paper, pressed: role.sand, fg: role.ink, border: role.outline, edge: role.outline },
  quiet: { bg: "transparent", pressed: role.sand, fg: role.ink, border: role.outline, edge: null },
  danger: { bg: "transparent", pressed: role.sand, fg: role.clay, border: role.clay, edge: null },
  cream: { bg: role.page, pressed: role.sand, fg: role.night, border: role.page, edge: role.faint },
  dark: { bg: "transparent", pressed: role.green, fg: role.page, border: "rgba(245, 234, 216, 0.55)", edge: null },
  ghost: { bg: "transparent", pressed: role.sand, fg: role.ink, border: role.outline, edge: null }, // old name for quiet
};

export function Button({ title, onPress, variant = "primary", compact, disabled = false, icon, style }: ButtonProps) {
  const v = look[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: compact ? layout.minTapTarget : layout.ctaHeight,
          paddingHorizontal: compact ? 14 : 20,
          paddingVertical: 8, // minHeight plus padding, so large text settings never clip
          backgroundColor: pressed ? v.pressed : v.bg,
          borderColor: v.border,
          borderBottomColor: v.edge ?? v.border,
          // The lip is 3 at rest and 1 when pressed; moving down 2 makes it look pushed in
          borderBottomWidth: v.edge && !pressed ? 3 : 1,
          transform: [{ translateY: pressed ? 2 : 0 }],
        },
        disabled && styles.disabled,
        style,
      ]}
    >
      {icon}
      <Text style={[compact ? text.smallStrong : text.strong, { color: v.fg }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space[2],
    borderRadius: radii.control,
    borderWidth: 1,
  },
  disabled: { opacity: 0.45 },
});
```

### `components/Tally.tsx`

New.

```tsx
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { motion, role } from "../lib/theme";

/** One stroke per ingredient, filled for the ones you have. Always show the count in words beside it. */
export function Tally({ have, total, onGreen = false }: { have: number; total: number; onGreen?: boolean }) {
  const on = onGreen ? role.page : role.green;
  const off = onGreen ? role.nightTrack : role.faint;
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: total }, (_, i) => (
        <Stroke key={i} index={i} height={onGreen ? 20 : 16} color={i < have ? on : off} />
      ))}
    </View>
  );
}

/** Grows up from the baseline, one after another, when the card appears. */
function Stroke({ index, height, color }: { index: number; height: number; color: string }) {
  const reduced = useReducedMotion();
  const grow = useSharedValue(reduced ? 1 : 0.2);
  useEffect(() => {
    grow.value = reduced
      ? 1
      : withDelay(index * motion.tallyStroke, withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }));
  }, [grow, index, reduced]);
  const style = useAnimatedStyle(() => ({ height: height * grow.value, opacity: grow.value }));
  return (
    <View style={{ height, justifyContent: "flex-end" }}>
      <Animated.View style={[styles.stroke, { backgroundColor: color }, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 3 },
  stroke: { width: 4, borderRadius: 1.5 },
});
```

### `components/Segments.tsx`

New.

```tsx
import { View } from "react-native";
import { role } from "../lib/theme";

/** Progress when the number of steps is known: onboarding and Cook mode. */
export function Segments({ done, total, onNight = false }: { done: number; total: number; onNight?: boolean }) {
  return (
    <View
      style={{ flexDirection: "row", gap: 4 }}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: total, now: done }}
    >
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: 3,
            borderRadius: 1.5,
            backgroundColor:
              i < done ? (onNight ? role.page : role.green) : onNight ? role.nightTrack : role.track,
          }}
        />
      ))}
    </View>
  );
}
```

### `components/Mark.tsx`

New.

```tsx
import { StyleSheet, View } from "react-native";
import { Check } from "lucide-react-native";
import { radii, role } from "../lib/theme";

/** The only checkbox and radio. Circle: one answer. Square: several. The row around it takes the tap. */
export function Mark({ on, kind = "check" }: { on: boolean; kind?: "check" | "radio" }) {
  return (
    <View style={[styles.mark, { borderRadius: kind === "radio" ? 11 : radii.check }, on && styles.on]}>
      {on && (kind === "check" ? <Check size={14} strokeWidth={2.4} color={role.page} /> : <View style={styles.dot} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { width: 22, height: 22, borderWidth: 1.5, borderColor: role.muted, alignItems: "center", justifyContent: "center" },
  on: { backgroundColor: role.green, borderColor: role.green },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: role.page },
});
```

### `components/Row.tsx`

New.

```tsx
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { layout, role, space, text } from "../lib/theme";

interface RowProps {
  label: string;
  detail?: string;
  /** Left of the label: a Mark or an icon */
  lead?: ReactNode;
  /** Right edge: a status word, quantity, Mark or chevron */
  trail?: ReactNode;
  /** Checked off: muted and struck through */
  done?: boolean;
  onPress?: () => void;
  accessibilityRole?: "button" | "checkbox" | "radio";
  checked?: boolean;
}

/** Every list row. Hairline below, nothing around it. */
export function Row({ label, detail, lead, trail, done, onPress, accessibilityRole = "button", checked }: RowProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? accessibilityRole : undefined}
      accessibilityState={checked === undefined ? undefined : { checked }}
      style={({ pressed }) => [
        styles.row,
        { minHeight: detail ? layout.rowHeightTwoLine : layout.rowHeight },
        pressed && { backgroundColor: role.sand },
      ]}
    >
      {lead}
      <View style={{ flex: 1 }}>
        <Text style={[text.label, { color: done ? role.muted : role.ink }, done && styles.done]}>{label}</Text>
        {detail ? <Text style={[text.small, { color: role.muted }]}>{detail}</Text> : null}
      </View>
      {trail}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: role.line,
    backgroundColor: role.page, // opaque, so swipe actions stay hidden behind it
  },
  done: { textDecorationLine: "line-through" },
});
```

### `components/Tabs.tsx`

New.

```tsx
import { Pressable, StyleSheet, Text, View } from "react-native";
import { role, space, text } from "../lib/theme";

interface TabsProps<T extends string> {
  items: ReadonlyArray<{ key: T; label: string }>;
  selected: T;
  onSelect: (key: T) => void;
}

/** The only tab control inside a screen. For a second level, use Chips under it. */
export function Tabs<T extends string>({ items, selected, onSelect }: TabsProps<T>) {
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {items.map(({ key, label }) => {
        const on = key === selected;
        return (
          <Pressable
            key={key}
            onPress={() => onSelect(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.tab, on && styles.tabOn]}
          >
            <Text style={[on ? text.strong : text.label, { color: on ? role.ink : role.muted }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", gap: space[6], borderBottomWidth: 1, borderBottomColor: role.line },
  tab: { height: 48, justifyContent: "center", marginBottom: -1, borderBottomWidth: 2, borderBottomColor: "transparent" },
  tabOn: { borderBottomColor: role.ink },
});
```

### `components/CookDone.tsx`

```tsx
import { useEffect, useRef } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";
import { layout, role, space, text } from "../lib/theme";
import { GrovrLogo } from "./GrovrLogo";

/**
 * End of Cook mode. The logo starts in the middle and its shelves fill, it slides left,
 * a green check pops in on the right and draws itself, then onFinished goes Home.
 */

const LOGO = 112;
const CHECK = 100;
const GAP = space[6];
const SLIDE_AT = 1300;
const POP_AT = 1800;
const TICK_AT = 2100;
const LEAVE_AT = 4200;
const TICK_LENGTH = 66;

const AnimatedPath = Animated.createAnimatedComponent(Path);

export function CookDone({ message, onFinished }: { message: string; onFinished: () => void }) {
  const reduced = useReducedMotion();
  const slide = useSharedValue(reduced ? 1 : 0);
  const pop = useSharedValue(reduced ? 1 : 0);
  const tick = useSharedValue(reduced ? 1 : 0);
  const finished = useRef(onFinished);
  finished.current = onFinished;

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
    if (!reduced) {
      slide.value = withDelay(SLIDE_AT, withTiming(1, { duration: 500, easing: Easing.bezier(0.3, 0.7, 0.2, 1) }));
      pop.value = withDelay(POP_AT, withSequence(withTiming(1.14, { duration: 250 }), withTiming(1, { duration: 200 })));
      tick.value = withDelay(TICK_AT, withTiming(1, { duration: 350, easing: Easing.out(Easing.quad) }));
    }
    const t = setTimeout(() => finished.current(), LEAVE_AT);
    return () => clearTimeout(t);
    // Plays once, when the screen appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Start: logo centered. End: logo and check centered as a pair.
  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(slide.value, [0, 1], [(CHECK + GAP) / 2, 0]) }],
  }));
  const checkStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.value), transform: [{ scale: pop.value }] }));
  const tickProps = useAnimatedProps(() => ({ strokeDashoffset: TICK_LENGTH * (1 - tick.value) }));

  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        <Animated.View style={logoStyle}>
          <GrovrLogo size={LOGO} animate="once" />
        </Animated.View>
        <Animated.View style={checkStyle}>
          <Svg width={CHECK} height={CHECK} viewBox="0 0 100 100">
            <Circle cx={50} cy={50} r={50} fill={role.green} />
            <AnimatedPath
              d="M28 52 L44 68 L73 36"
              fill="none"
              stroke={role.page}
              strokeWidth={8}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={[TICK_LENGTH, TICK_LENGTH]}
              animatedProps={tickProps}
            />
          </Svg>
        </Animated.View>
      </View>
      <Text style={[text.display, styles.message]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    paddingTop: 176, // the same place the logo sits on every screen
    gap: 20,
    paddingHorizontal: layout.screenGutter,
    backgroundColor: role.page,
  },
  row: { flexDirection: "row", alignItems: "center", gap: GAP },
  message: { color: role.ink, textAlign: "center" },
});
```

### `components/ScanPhotos.tsx`

```tsx
import { useEffect, useRef } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { Check } from "lucide-react-native";
import { radii, role, space, text } from "../lib/theme";

/**
 * Onboarding: "Spotting ingredients..." while the kitchen photos are read together.
 * A check pops onto each photo as its result arrives. The line creeps toward 92%,
 * fills when every photo is done, then onFinished runs.
 * Pass only the spots that have a photo: a skipped spot is left out.
 */

export interface ScanPhoto {
  key: string; // "fridge" | "pantry" | "spice"
  label: string; // read aloud, not drawn
  uri: string;
  done: boolean;
}

const WIDTH = 104;
const HEIGHT = 138;
const BADGE = 30;
const CREEP_MS = 20000; // a read usually takes 15 to 20 seconds
const LINGER_MS = 600; // long enough to see the last check

export function ScanPhotos({ photos, onFinished }: { photos: ScanPhoto[]; onFinished: () => void }) {
  const reduced = useReducedMotion();
  const line = useSharedValue(0);
  const finished = useRef(onFinished);
  finished.current = onFinished;
  const allDone = photos.length > 0 && photos.every((p) => p.done);

  useEffect(() => {
    if (!allDone) {
      line.value = withTiming(0.92, { duration: CREEP_MS, easing: Easing.out(Easing.quad) });
      return;
    }
    line.value = withTiming(1, { duration: reduced ? 0 : 300 });
    const t = setTimeout(() => finished.current(), LINGER_MS);
    return () => clearTimeout(t);
  }, [allDone, line, reduced]);

  const lineStyle = useAnimatedStyle(() => ({ width: `${line.value * 100}%` }));

  return (
    <View style={styles.wrap}>
      <View style={styles.photos}>
        {photos.map((p) => (
          <Photo key={p.key} photo={p} reduced={reduced} />
        ))}
      </View>
      <View style={styles.status}>
        <Text style={[text.heading, styles.title]} accessibilityLiveRegion="polite">
          Spotting ingredients...
        </Text>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, lineStyle]} />
        </View>
      </View>
    </View>
  );
}

function Photo({ photo, reduced }: { photo: ScanPhoto; reduced: boolean }) {
  const pop = useSharedValue(photo.done ? 1 : 0);

  useEffect(() => {
    if (!photo.done) pop.value = 0;
    else if (reduced) pop.value = 1;
    else pop.value = withSequence(withTiming(1.14, { duration: 220 }), withTiming(1, { duration: 130 }));
  }, [photo.done, pop, reduced]);

  const badge = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

  return (
    <View accessible accessibilityLabel={`${photo.label} photo, ${photo.done ? "done" : "reading"}`}>
      <Image source={{ uri: photo.uri }} style={styles.photo} resizeMode="cover" />
      <Animated.View style={[styles.badge, badge]}>
        <Check size={14} color={role.page} strokeWidth={2.6} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: space[8] },
  photos: { flexDirection: "row", gap: space[3] },
  photo: { width: WIDTH, height: HEIGHT, borderRadius: radii.card, backgroundColor: role.track },
  badge: {
    position: "absolute",
    right: -6,
    bottom: -6,
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    borderWidth: 3,
    borderColor: role.page,
    backgroundColor: role.green,
    alignItems: "center",
    justifyContent: "center",
  },
  status: { alignSelf: "stretch", gap: space[3] },
  title: { color: role.ink, textAlign: "center" },
  track: { height: 3, borderRadius: 1.5, backgroundColor: role.track, overflow: "hidden" },
  fill: { height: 3, borderRadius: 1.5, backgroundColor: role.green },
});
```
