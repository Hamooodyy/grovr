# Recipe import: spec

Status: draft, 2026-12-24. Nothing built yet.

## Goal

Let people bring the recipes they already cook into their Grovr cookbook. Most people find recipes on social media, so TikTok and Instagram Reels matter as much as recipe websites.

An imported recipe is an ordinary cookbook recipe: same fields as one Grovr wrote (title, description, cook time, difficulty, servings, ingredients, steps). Everything that works on saved recipes works on it: Cook mode, "X in your kitchen", adding missing items to My list, and sharing with the household.

## Sources

| Source | How the person brings it in | How Grovr reads it |
|---|---|---|
| Recipe website | Paste the link | The recipe data sites publish for Google (no AI needed). AI only fills gaps, or reads the page when a site has no such data |
| Photo | Take a photo or pick one: cookbook page, handwritten card, screenshot | AI reads the image (the model kitchen scan uses) |
| TikTok | Paste the link | Caption and creator from TikTok's public lookup. If the caption doesn't hold the recipe, ask for the video (next row) |
| Video (TikTok, Instagram Reel, anything) | Save the video to the phone (or screen-record it), then pick it in Grovr | Voiceover turned into text + ~10 still frames read for on-screen text + caption if known, combined by AI |
| Pasted text | Paste a caption, note or message | AI sorts it into a recipe |

Instagram links: Instagram's caption lookup needs a Meta-approved developer app and may not return captions. Until that's confirmed, a pasted Reel link goes straight to "save the video and pick it here".

Never download videos from TikTok's or Instagram's servers: it breaks their terms and breaks often.

## Flow

1. **Cook tab → cookbook → "Import a recipe".** One screen with three choices: Paste a link, Photo, Video. Pasted text goes in the same box as links: Grovr tells them apart.
2. **Working.** A short progress state ("Reading the recipe…"). Videos take longer, so say so ("Watching the video… this takes up to a minute").
3. **Not enough to work with.** A TikTok caption without the recipe: "This video's caption doesn't have the full recipe. Save the video to your phone and pick it here, and we'll watch it for you." Not a recipe at all (a dance video, a menu): "We couldn't find a recipe here."
4. **Review.** The recipe as it will be saved, every field editable. Amounts the AI estimated (common with videos) are marked "estimated" so the person checks them. Any diet conflict shows here (below).
5. **Save.** Lands in the cookbook like any saved recipe, shared with the household.

## Diet and allergy conflicts

If an imported recipe has something on the household's allergies, restrictions or "never eat" list, **show a warning** on the review screen and on the recipe ("Has shellfish, which is on your never-eat list"). **Never change the recipe, and never block saving it.** It's their recipe.

Non-food content is still rejected, as everywhere else in Grovr.

## Credit

Imported recipes keep where they came from: the link and the creator or site name. The recipe shows "From @creator on TikTok" or "From NYT Cooking", tapping it opens the original. Photos and pasted text have no source.

## Limits

Own daily limits, separate from chat, in `lib/daily-limit.ts`:

- Photos, links and text: **10 a day**
- Videos: **5 a day**
- Videos up to **3 minutes**. Longer: "Videos up to 3 minutes for now."

Same rules as other AI features: failed imports don't count, and the per-minute cap applies.

## What changes

- **Server:** one import endpoint (link, text, photo); one video endpoint. Same login, limits and non-food check as other AI routes.
- **Database:** two new fields on saved recipes: `source_url`, `source_name`. Nothing else.
- **App:** the Import screen, the review screen, the credit line and warning on the recipe screen.
- **"X in your kitchen"** for imports is worked out from the household's actual kitchen, not the AI's guess.

## Technical constraints for video

- Vercel accepts about 4.5 MB per request, and most videos are bigger: videos upload to file storage first (Vercel Blob), and the server reads them from there.
- Server functions stop at 60 seconds. Transcribing up to 3 minutes and reading ~10 frames should fit. Decide in the build plan whether frames are pulled on the phone (needs a new native module, so a TestFlight build) or on the server.
- Cost: a few cents per video, versus fractions of a cent for links and text.
- Delete uploaded videos once the recipe is read. Grovr keeps the recipe, not the video.

## Build order

1. Links (websites + TikTok captions) and pasted text. App update only.
2. Photos. App update only.
3. Videos. App update, unless frames are pulled on the phone.
4. Later: share straight from TikTok, Instagram or Safari with the iPhone share button. Needs a new TestFlight build.

## Not in v1

- Downloading videos from TikTok or Instagram directly.
- Importing many recipes at once (a whole cookbook, another app's export).
- Editing a recipe after it's saved (no recipe can be edited after saving today).

## Open questions

- Answered: saved recipes can't be edited today, so the review screen is the only place to fix an import.
- Does Instagram's caption lookup work for us? Check before building link support for Reels.
- How often do TikTok captions hold the full recipe? Test with 20 real recipe links before step 1 ships, to know how often people get sent to video upload.
