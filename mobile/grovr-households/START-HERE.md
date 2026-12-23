# Building shared households with Claude Code

1. Unzip this into the top folder of your Grovr project, next to `grovr-design`, as a new folder called `grovr-households`.
2. Commit your current work: `git add -A && git commit -m "Before households"`.
3. Run `claude` and paste the prompts below one at a time. Look at the app after each.

## Prompt 1: plan

> Read grovr-households/HOUSEHOLDS.md in full, and DESIGN.md for the rules it builds on. Look at every picture in grovr-households/design/png. Then look at how the app stores the kitchen, shopping list, preferences and cookbook today, and tell me what has to change on the server and in the app for households to work as section 1 and 2 describe. Don't change anything yet. List anything the design doesn't answer.

Read the plan before going on. The server work (who owns the data, invites, the one-household rule) is the biggest part and the design doesn't decide it.

## Prompt 2: build the screens

Use this once for each group, replacing the last line:

> Build these screens to match the design exactly. For each one, look at its picture in grovr-households/design/png and read the matching file in grovr-households/design/screens for exact sizes, spacing, colors and words. Follow HOUSEHOLDS.md and DESIGN.md, and reuse the existing components. Use real data, not the sample names. When done, run the app in an iPhone simulator that is 390 points wide, take a screenshot of each screen with `xcrun simctl io booted screenshot`, and compare it with the picture side by side. List every difference, fix them, and repeat until there are none. Run the type checker, then commit.
>
> Screens: GROUP

Groups, in order:

1. ProfileHouseholdSolo, ProfileHousehold, ProfileHouseholdMember, ProfileHouseholdFull, HouseholdInviteSent
2. HouseholdInvite, HouseholdInviteError, HouseholdMemberActions
3. HouseholdInviteCard, HouseholdInviteCards, HouseholdInviteCancelled, HouseholdAccept, HouseholdAcceptBlocked, HouseholdRemoved
4. ListShared, KitchenShared

## Prompt 3: check

> Go through section 7 of HOUSEHOLDS.md and build the states that aren't drawn. Then check every household screen at the largest text size and with Reduce Motion on, and walk each flow in section 4 end to end with two test accounts. Show me what you found, fix it, and commit.

## Good to know

- Simulator screenshots need a Mac with Xcode. Without one, take screenshots on your phone and drag them into Claude Code.
- Testing the invite flow needs two accounts signed in on two simulators or devices.
