# Building this with Claude Code

1. Unzip this into the top folder of your Grovr project (the folder that contains `mobile/`), as a new folder called `grovr-design`.
2. Open a terminal in the project's top folder and commit your current work: `git add -A && git commit -m "Before redesign"`. You can always come back to this point.
3. Run `claude`, then paste the prompts below one at a time. Look at the app after each before pasting the next.

Work in this order. Asking for everything at once is the main way screens come out "close" rather than exact.

## Prompt 1: foundation

> Read grovr-design/DESIGN.md in full. Create a git branch called redesign. Copy DESIGN.md to the top of this repo. Add to CLAUDE.md (create it if needed): "For any UI work, read DESIGN.md first. The pictures in grovr-design/design/png are the target." Then do steps 1 and 2 of section 11: theme, font, shared components. Before replacing any existing file, compare it with ours and keep any props or behavior the app still uses. Copy the logo files from design-assets over the ones in mobile/assets, keeping the names the app imports, and do the Launch changes in section 4. Run the type checker, fix everything it reports, then commit.

## Prompt 2: one group of screens at a time

Use this once for each group, replacing the last line:

> Rebuild these screens to match the design exactly. For each one, look at its picture in grovr-design/design/png and read the matching file in grovr-design/design/screens for exact sizes, spacing, colors and words. Follow DESIGN.md. Keep all existing data, API calls and behavior, unless section 7 changes it. Use real app data in place of the sample data. When done, run the app in an iPhone simulator that is 390 points wide, take a screenshot of each screen with `xcrun simctl io booted screenshot`, and compare it with the picture side by side. List every difference, fix them, and repeat until there are none. If you can't reach a screen or state, tell me rather than guessing. Run the type checker, then commit.
>
> Screens: GROUP

Groups, in order:

1. Launch, SignIn, SignUp, Verify, Forgot, ForgotCode, ForgotNew, Offline
2. Welcome, Household, Food, Cooking, Ready
3. OnbScan, OnbPantry, OnbSpice, OnbScanProgress, OnbScanError, OnbScanReview, OnbScanItem (the new flow in section 7)
4. Main, HomeBare, HomeError, and the tab bar
5. Kitchen, KitchenEmpty, KitchenCooking, KitchenAdd, KitchenEdit
6. Cook, CookLoading, Cookbook, CookbookEmpty, Dislike
7. List, ListEmpty, ListAdd, ListExtra, ListDone
8. Profile, Recipe, RecipeFull
9. Ask, AskReply, AskLimit
10. CookPrep, CookBought, CookStep, CookTimer, CookAsk, CookAskReply, CookFinish, CookDislike, CookDone
11. Scan, ScanProgress, ScanReview, ScanItem, ScanError

## Prompt 3: animations

> Go through both tables under Motion in section 4 of DESIGN.md. For each row, confirm it's built with the timing given, and fix any that aren't. Use the provided GrovrLogo, CookDone, ScanPhotos, Tally and Button components rather than writing new ones. Record the simulator with `xcrun simctl io booted recordVideo` for Welcome, the onboarding photo reading, and the end of Cook mode, pull frames from the recordings, and check them against the timings. Then give me a list of each animation and how to see it. Commit.

Watch the animations yourself on a real phone. It's the one thing Claude Code can't fully judge.

## Prompt 4: final check

> Review every screen against the checklist in section 10 of DESIGN.md, with Reduce Motion on and at the largest text size. Search for anything on the Never list in section 9. Do the clean up in step 4 of section 11. Show me what you found, fix it, and commit.

## Good to know

- The grey boxes labeled "Your photo" are stand-ins for the customer's real photos. Section 5, Photos, tells Claude Code what goes in each.
- Simulator screenshots need a Mac with Xcode. Without one, take screenshots on your phone and drag them into Claude Code.
- The new launch logo needs a new app build to show up.
- The timer sound needs a sound file. Skip it for now, or add one and tell Claude Code where it is.
