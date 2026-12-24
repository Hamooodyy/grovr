# Design brief: Recipe import

Design the screens for importing a recipe into the Grovr cookbook, for the Grovr iOS app.

## What you're working with

- **Follow the existing Grovr design system exactly**: `DESIGN.md` (colors, type, spacing, buttons, rows, sheets, toasts, motion, copy rules) and the pictures in `grovr-design/design/png`. This is an add-on, like `grovr-households`: reuse what exists, add only what's new.
- **Closest existing screens to build on:**
  - `Cookbook.png`: the Cook tab's Cookbook, where the entry point goes.
  - `Recipe.png` / `RecipeFull.png`: the recipe screen. An imported recipe looks the same, plus a credit line and sometimes a warning.
  - `Scan.png`, `ScanProgress.png`, `ScanError.png`, `ScanReview.png`, `ScanItem.png`: the kitchen photo scan. Picking a photo, waiting, failing and reviewing should feel like the same family.
  - `AskLimit.png`: how a daily limit looks.
- iPhone, 390 points wide. Light theme only.

## The feature in one paragraph

People save recipes all over the place: TikTok, Instagram Reels, recipe websites, cookbook pages, handwritten cards. Import lets them bring any of those into their Grovr cookbook. Grovr reads the source (a link, a photo or a saved video), writes it up as a normal Grovr recipe, shows it for review, and saves it. Once saved, it behaves like any cookbook recipe: Let's cook, "Have 6 of 8", Add to list, shared with the household.

## Who it's for

Home cooks who find recipes on social media. They aren't patient with forms. Importing should feel like "paste, wait a few seconds, check, save".

## Screens and states

Names in **bold** are the picture names to deliver.

### 1. Entry point
- **CookbookImport**: Cookbook with a clear way to import a recipe. Your call where (header action, a row above Saved/Cooked, a button). It must not push the recipes down much: the cookbook is the point of the screen.
- **CookbookEmptyImport**: the empty cookbook (`CookbookEmpty.png`) with import offered as a way to start.

### 2. Choose a source
- **Import**: one screen or sheet with three ways in:
  - **Paste a link**: recipe website, TikTok or Instagram link. The same field accepts pasted text (a caption, a note), so the label should cover both, e.g. "Paste a link or recipe".
  - **Photo**: take one or pick one. Cookbook page, recipe card, screenshot.
  - **Video**: pick a video saved on the phone. Short note: TikTok and Instagram videos can be saved to the phone first, up to 3 minutes.
- **ImportPasted**: the link field filled in, ready to go.

### 3. Working
- **ImportReading**: reading a link, text or photo. A few seconds.
- **ImportWatching**: reading a video. Up to a minute, so set that expectation ("Watching the video… this takes up to a minute"). Can they leave and come back? Show what happens if so.

### 4. Not enough to work with
- **ImportNeedsVideo**: a TikTok link whose caption doesn't have the recipe. Ask for the video, explaining how in one line (save it in TikTok, then pick it here), with a button to pick it.
- **ImportInstagramLink**: an Instagram link: same as above, Grovr needs the saved video.
- **ImportNotRecipe**: nothing recipe-like found (a dance video, a menu, a blurry photo). Friendly, with Try again / Try another.
- **ImportError**: couldn't reach the site or something failed. Retry.
- **ImportVideoTooLong**: video over 3 minutes.
- **ImportLimit**: daily limit reached (10 imports a day; 5 videos a day). Match `AskLimit.png`.

### 5. Review before saving
- **ImportReview**: the recipe as it will be saved: title, description, time, level, servings, ingredients (amount + name), steps, and the source credit. Everything editable. This is the only chance to fix it: saved recipes can't be edited yet. Primary action: Save to cookbook. Secondary: discard.
- **ImportReviewEstimated**: amounts the AI guessed (common with videos) are marked as estimated, so people check them. Show a short note explaining the mark once, not on every row.
- **ImportReviewWarning**: the recipe has something on the household's allergy, restriction or "never eat" list. Show a warning that names it ("Has shellfish, which is on your never-eat list"). **It's a warning only**: the recipe isn't changed and saving isn't blocked. Not alarming, but impossible to miss.
- **ImportEditIngredient**: editing one ingredient (amount, unit, name), and adding or removing one. Likely a sheet, like `ScanItem.png`.
- **ImportEditStep**: editing one step, adding or removing one.

### 6. After saving
- **ImportSaved**: back in the Cookbook with the new recipe there and a toast ("Saved to your cookbook").
- **RecipeImported**: the recipe screen for an imported recipe: `Recipe.png` plus the credit line ("From @lindsay.cooks on TikTok", "From NYT Cooking"), which opens the original. Photo and pasted-text imports have no credit.
- **RecipeImportedWarning**: the same recipe screen with the diet warning, so it's still visible after saving.

## Words

Follow the copy rules in `DESIGN.md`: plain, short, human, no exclamation marks. Say "recipe", "link", "photo", "video". Never "AI", "parse", "extract", "import failed", "invalid URL".

## Don't

- No onboarding carousel or tutorial for this feature.
- No new colors, fonts or components where an existing one fits.
- Don't show the video itself or a player. Grovr keeps the recipe, not the video.
- Don't design sharing from TikTok/Instagram/Safari with the iPhone share button yet. That comes later.

## Deliver

The same package as `grovr-households`:

- `design/png/`: a picture of every screen and state above, at 2x.
- `design/screens/`: the same screens as web pages with exact sizes, colors and words.
- `IMPORT.md`: what's new on top of `DESIGN.md` (new components, the estimated mark, the warning, the credit line), plus states that aren't drawn.
- `START-HERE.md`: build prompts in groups, as in `grovr-households/START-HERE.md`.

Use sample data that looks real: a TikTok pasta recipe with a couple of estimated amounts, a handwritten card for the photo case, and a shrimp recipe for the warning.
