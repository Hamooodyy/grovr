# Building recipe import with Claude Code

1. Unzip this into the top folder of your Grovr project, next to `grovr-design`, as a new folder called `grovr-import`.
2. Commit your current work: `git add -A && git commit -m "Before recipe import"`.
3. Run `claude` and paste the prompts below one at a time. Look at the app after each.

## Prompt 1: plan

> Read grovr-import/IMPORT.md in full, and DESIGN.md for the rules it builds on. Look at every picture in grovr-import/design/png. Then look at how recipes are stored and created today (the cookbook, recipe detail, and the AI calls the kitchen scan uses), and tell me what has to change on the server and in the app for import to work as sections 1 and 3 describe: reading links, text, photos and videos; the daily limits; background video reads; diet warnings against the household's lists. Don't change anything yet. List anything the design doesn't answer.

Read the plan before going on. The server work (fetching pages, reading videos, limits) is the biggest part and the design doesn't decide it.

## Prompt 2: build the screens

Use this once for each group, replacing the last line:

> Build these screens to match the design exactly. For each one, look at its picture in grovr-import/design/png and read the matching file in grovr-import/design/screens for exact sizes, spacing, colors and words. Follow IMPORT.md and DESIGN.md, and reuse the existing components. Use real data, not the sample recipes. When done, run the app in an iPhone simulator that is 390 points wide, take a screenshot of each screen with `xcrun simctl io booted screenshot`, and compare it with the picture side by side. List every difference, fix them, and repeat until there are none. Run the type checker, then commit.
>
> Screens: GROUP

Groups, in order:

1. CookbookImport, CookbookEmptyImport, Import, ImportPasted, ImportLimit
2. ImportReading, ImportWatching, CookbookImporting, CookbookImportReady
3. ImportNeedsVideo, ImportInstagramLink, ImportNotRecipe, ImportError, ImportVideoTooLong
4. ImportReview, ImportEditIngredient, ImportEditStep, ImportReviewEstimated, ImportReviewWarning
5. ImportSaved, RecipeImported, RecipeImportedWarning

## Prompt 3: check

> Go through section 6 of IMPORT.md and build the states that aren't drawn. Then check every import screen at the largest text size and with Reduce Motion on, and walk the flows in section 3 end to end: a recipe website, a TikTok link with the recipe in the caption, one without, an Instagram link, a photo, a video under 3 minutes (leaving the app while it reads), one over 3 minutes, and a recipe that triggers the diet warning. Show me what you found, fix it, and commit.

## Good to know

- Simulator screenshots need a Mac with Xcode. Without one, take screenshots on your phone and drag them into Claude Code.
- To test videos, save a few short TikTok or Instagram cooking videos to the simulator's Photos (drag them onto the simulator window).
