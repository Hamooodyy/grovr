# Grovr recipe import: design

Bringing a recipe into the Grovr cookbook from a link, pasted text, a photo or a saved video. This is an add-on to `DESIGN.md` at the top of the repo: every rule there still applies (colors, type, spacing, buttons, rows, sheets, toasts, motion, copy). This file covers only what's new.

| Folder | What's in it |
|---|---|
| `design/png/` | A picture of every screen and state, at 2x. This is what the finished app should look like |
| `design/screens/` | The same screens as web pages, with exact sizes, colors and words. Read them for measurements. They are references: rebuild them in React Native, never ship the HTML |

**If this file and a picture disagree, the picture wins.** The recipes, handles and counts in the pictures are sample data.

## 1. The feature

Grovr reads the source, writes it up as a normal Grovr recipe, shows it for review, and saves it. Once saved, an imported recipe behaves like any cookbook recipe: Let's cook, "Have 6 of 8", Add to list, shared with the household.

| Source | How it's read | How long |
|---|---|---|
| Recipe website link | Read the page | A few seconds |
| TikTok link | Read the caption. If the recipe isn't in it, ask for the saved video | A few seconds |
| Instagram link | Can't be opened: always ask for the saved video | None |
| Pasted text (a caption, a note) | Read the text | A few seconds |
| Photo (cookbook page, recipe card, screenshot) | Read the photo | A few seconds |
| Saved video, up to 3 minutes | Watch the video | Up to a minute, and can run in the background |

Limits (decided after the design, overrides the pictures where they differ): **10 link, text or photo imports a day, plus 5 videos a day**, counted separately. The count line stays "{n} of 10 imports left today" for links, text and photos; the video limit shows only on Choose a video. A failed import (no recipe found, couldn't reach the site, too long) doesn't count.

## 2. Screens

| Picture | What it shows | Built on |
|---|---|---|
| `CookbookImport` | Import button at the right of the Saved and Cooked chips | `recipes` (Cookbook) |
| `CookbookEmptyImport` | Empty cookbook offering Import a recipe | `recipes` (Cookbook) |
| `Import` | Paste box, then Take a photo, Choose a photo, Choose a video. Imports left today above Read recipe, which is disabled until something is pasted | new route |
| `ImportPasted` | A TikTok link pasted, with a clear button. Read recipe enabled | new route |
| `ImportLimit` | Daily limit: paste box and rows disabled, the message in place of the count | new route |
| `ImportReading` | Reading a link, text or photo: the logo's shelves stocking, a progress line | new route |
| `ImportWatching` | Reading a video, with the minute-long expectation and Keep going in the background | new route |
| `CookbookImporting` | Back in the Cookbook while a video is still being read: a sand card at the top | `recipes` |
| `CookbookImportReady` | The same card once it's done: Check it opens the review | `recipes` |
| `ImportNeedsVideo` | A TikTok link with no recipe in its caption | new route |
| `ImportInstagramLink` | Any Instagram link | new route |
| `ImportNotRecipe` | Nothing recipe-like found | new route |
| `ImportError` | Couldn't reach the site | new route |
| `ImportVideoTooLong` | Video over 3 minutes | new route |
| `ImportReview` | Review of a handwritten-card photo: no credit | new route |
| `ImportEditIngredient` | Editing one ingredient, in a sheet | new sheet |
| `ImportEditStep` | Editing one step, in a sheet | new sheet |
| `ImportReviewEstimated` | Review of a TikTok video with three estimated amounts | new route |
| `ImportReviewWarning` | Review of a recipe with shrimp, which is on the never-eat list | new route |
| `ImportSaved` | Back in the Cookbook, the recipe at the top of Want to cook, toast "Saved to your cookbook" | `recipes` |
| `RecipeImported` | Recipe screen with the credit line | `recipe-detail` |
| `RecipeImportedWarning` | Recipe screen with the credit and the diet warning | `recipe-detail` |

## 3. Flow

```
Cookbook > Import > paste, or pick a photo or video > Reading / Watching > Check the recipe > Save to cookbook > Cookbook + toast
                                                          |                     |
                                                          |                     +-- tap a row > edit sheet > back to Check the recipe
                                                          +-- not enough > the matching screen in section 2
Watching > Keep going in the background > Cookbook with the Watching card > (done) Check it > Check the recipe
```

- Back from Reading or Watching goes back to Import and keeps the paste. Back from a video read asks first, because it uses a video import.
- Discard on Check the recipe asks first ("Discard this recipe?"), with the system alert. Discarding still counts the import.
- A recipe left unchecked in the background card stays there until it's saved or discarded. Only one background import at a time: while one runs, Choose a video shows "Wait for the video you're importing to finish."

## 4. New pieces

All built from components that already exist. Nothing new in the theme.

**Import button.** A small secondary button (44 tall) with the `Download` icon and "Import", pushed to the right of the Saved and Cooked chips, so the cookbook doesn't move down at all. In the empty cookbook, a full-size secondary "Import a recipe" under the sentence, left-aligned.

**Paste box.** Labelled "Link or recipe". A paper box 120 tall that grows with the text, `outline` border, 12 corners. Empty, it shows the placeholder "Paste a link or the recipe text" and a small secondary Paste button with `ClipboardPaste`. Filled, the Paste button goes and a 32 sand clear button (`X`) sits top right. Long links break anywhere.

**Source rows.** Rows 76 tall: a 24 green icon (`Camera`, `Image`, `Video`), title over a muted line, chevron. Under the heading "Or use a photo or video".

**Imports left.** A muted `small` line centered above Read recipe: "8 of 10 imports left today". Always shown, like the kitchen scan's count.

**Working screens.** The 112 logo in its usual place (top 176), shelves stocking on loop, then the heading, a progress line and a muted sentence, all centered. The line creeps toward 90% and fills when the recipe arrives. For a photo, show the photo (270 wide) in place of the logo, as `ScanProgress` does.

**Background card.** A sand card at the top of the Cookbook, above the search: the empty-shelf mark at 28, the title (`strong`), and a progress line along the bottom. When done, the title changes, the recipe's name appears under it as a muted line, and the progress line becomes a small primary "Check it" button. Leaving Grovr completely and coming back shows the same card.

**Source card.** On the "not enough" screens, a paper card 280 wide with a 40 sand circle (`Link` or `Video` icon), the source on two lines (handle or site over the address, or "Saved video" over its length), each cut with an ellipsis. It stands where the photo stands on `ScanError`, so those screens are centered like it.

**Review screen.** Heading "Check the recipe", the credit line under it when there is one, then fields: Title and Description (both body size, like every other field; changed after the design), and Time, Level and Servings side by side. Then "Ingredients (8)" and "Method (4)" as rows that open edit sheets, each list followed by a secondary "Add ingredient" or "Add step". The close button top left is `X` with the label "Discard". Footer: Save to cookbook (primary), Discard (quiet).

**Ingredient rows.** Amount in muted `small` (72 wide), name in `label`, chevron. 52 tall.

**Estimated mark.** An amount Grovr guessed gets a clay "~" before it and a dotted clay underline: `~2 tbsp`. One sand note above the ingredient list explains it, once: "~ Marked amounts are our best guess from the video. Check them before saving." Editing an estimated amount and saving removes its mark. The mark never appears after saving.

**Diet warning.** A paper box with a 1.5 clay border, 12 corners, the clay `TriangleAlert` icon, then "Has shrimp, which is on your never-eat list" in `strong`, on its own. Under the credit line on Check the recipe, and under the description and credit on the recipe screen, so it's the first thing read after the title. The ingredient it's about gets a clay second line, "On your never-eat list" (or "On your allergy list", "Not vegetarian" and so on). It never blocks saving. Several matches: "Has shrimp and peanuts, which are on your never-eat and allergy lists". Screen readers read it as a note.

**Credit line.** A green underlined link with a 16 `Link` icon: "From @lindsay.cooks on TikTok", "From NYT Cooking" (the site's own name). Opens the original in the browser. Photo and pasted-text imports have none.

**Edit ingredient sheet.** Name, Amount (typed, so "1/2" and "1 1/2" work), and Unit as a row of chips (tsp, tbsp, cup, oz, ct, plus lbs, clove, pinch and the rest scrolling sideways). Save, Remove ingredient (danger), Cancel. "Add ingredient" opens the same sheet titled "Add ingredient", without Remove.

**Edit step sheet.** Titled "Step 3", one multi-line field, then Save, Remove step (danger), Cancel. "Add step" opens it titled "New step".

## 5. Words

| Where | Words |
|---|---|
| Import title | Import a recipe |
| Paste box | Link or recipe · Paste a link or the recipe text · Paste |
| Source rows | Take a photo · A cookbook page or recipe card / Choose a photo · A screenshot works too / Choose a video · Save it from TikTok or Instagram first. Up to 3 minutes. |
| Count and button | {n} of 10 imports left today · Read recipe |
| Reading | Reading the recipe... · This takes a few seconds. |
| Watching | Watching the video... · This takes up to a minute. You can leave, and the recipe will be waiting in your cookbook. · Keep going in the background |
| Background card | Watching your video... / Your recipe is ready to check · {title} · Check it |
| TikTok needs the video | This one needs the video · The recipe isn't in the caption. Save the video in TikTok, then choose it here. · Choose the video · Try another link |
| Instagram | Instagram needs the video · Grovr can't open Instagram links. Save the reel in Instagram, then choose it here. |
| No recipe | No recipe found · We couldn't find a recipe in that {video/photo/page}. Try another, or paste the recipe as text. This didn't use up an import. · Try another · Try again |
| Site error | Couldn't reach that site · It may be down for a moment. Try again, or paste the recipe as text. This didn't use up an import. |
| Too long | That video is too long · Videos can be up to 3 minutes. For a longer one, paste the recipe from the caption or a website instead. · Choose another video |
| Limit | You've reached your daily limit · Video limit only: Choose a video's second line becomes "You've reached today's video limit" |
| Review | Check the recipe · Title · Description · Time · Level · Servings · Ingredients ({n}) · Method ({n}) · Add ingredient · Add step · Save to cookbook · Discard |
| Estimated note | Marked amounts are our best guess from the video. Check them before saving. |
| Warning | Contains {item} (changed after the design; the ingredient's own line still says which list) |
| Saved | Saved to your cookbook |
| Credit | From {handle} on TikTok · From {site name} |

Never "AI", "parse", "extract", "import failed" or "invalid URL".

## 6. States not drawn

- **Video limit only:** at 5 videos, Choose a video is disabled with "You've reached today's video limit" as its second line; links and photos still work.
- **Reading a photo:** `ImportReading` with the photo in place of the logo (see Working screens).
- **Pasted text that's too short** (under about 20 characters and not a link): Read recipe stays disabled.
- **A page with several recipes:** take the first, and say so in a muted line under the credit: "That page had 3 recipes. We took the first."
- **Saving:** the button shows its loading state; on failure, stay on Check the recipe with "Couldn't save. Please try again." as a toast.
- **Offline:** the existing Couldn't connect screen.
- **Largest text size:** the Time, Level and Servings fields stack one per line; ingredient amounts move above the name.

## 7. Out of scope

Sharing into Grovr from TikTok, Instagram or Safari with the iPhone share button (later). Editing a recipe after it's saved. Showing or keeping the video itself. No onboarding or tutorial for this feature.
