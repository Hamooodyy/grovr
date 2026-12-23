# Grovr shared households: design

The screens for sharing one Grovr kitchen between the people who cook and shop together. This is an add-on to `DESIGN.md` at the top of the repo: every rule there still applies (colors, type, spacing, buttons, rows, sheets, toasts, motion, copy). This file only covers what's new.

| Folder | What's in it |
|---|---|
| `design/png/` | A picture of every new screen and state, at 2x. This is what the finished app should look like |
| `design/screens/` | The same screens as web pages, with exact sizes, colors and words. Read them for measurements. They are references: rebuild them in React Native, never ship the HTML |

**If this file and a picture disagree, the picture wins.** Names, emails and counts in the pictures (Maya, Sam, Alex, 24 items) are sample data.

## 1. What a household is

A household is the people who cook and shop together. Every account starts as a household of one, so people on their own see no change until they invite someone.

| Area | Shared or personal |
|---|---|
| My list | Shared. Anyone adds, checks off and removes. Items show who added them |
| My kitchen (fridge, pantry, spice rack) | Shared. Freshness, Use soon and recipe matching use it |
| Dietary restrictions, allergies, likes and "Not a fan of" | Shared and combined. Everyone's entries apply to every recipe. Any member can edit |
| Cookbook (saved, cooked) and ratings | Shared |
| Sign-in and account | Personal |
| Daily idea notification on or off | Personal. The idea comes from the shared kitchen |
| Daily AI limits (chat, scans) | Personal. Not shown anywhere in household screens |

## 2. Rules

- Up to **6 members**, exactly **one owner**.
- Anyone can invite by email and cancel invites they sent. Only the owner can remove a member or make someone else the owner.
- The owner can leave only after making someone else the owner, or when alone.
- **Invites are by typed email only.** The inviter always sees "Invite sent", whether or not that email has a Grovr account, so the app never reveals who uses Grovr. An invite to an email with no account waits and appears if that email signs up.
- Only the invited account can accept. The invite appears inside their app: no links or codes.
- **One household at a time.** Someone in a household with other people must leave it before accepting another invite. Someone in a household of one can accept directly.
- Joining asks about their own kitchen (combine or use theirs), unless their kitchen is empty.
- Leaving or being removed gives the person a copy of the household's kitchen, list, preferences and cookbook as their own household of one.
- No notifications for list changes.

## 3. Screens

| Picture | What it shows | Built on |
|---|---|---|
| `ProfileHouseholdSolo` | Household section when you're on your own: one sentence and Invite someone | `profile` |
| `ProfileHousehold` | You're the owner: members, a pending invite with Cancel, Invite someone, the shared note, Leave household | `profile` |
| `ProfileHouseholdMember` | You're a member: no chevrons, Sam tagged Owner | `profile` |
| `ProfileHouseholdFull` | 6 of 6: Invite someone disabled, with the reason under it | `profile` |
| `HouseholdInviteSent` | After sending: the new pending invite in the list, toast "Invite sent to alex@example.com" | `profile` |
| `HouseholdInvite` | Invite sheet | new sheet |
| `HouseholdInviteError` | Invite sheet with "Check the email address." | new sheet |
| `HouseholdMemberActions` | Owner taps a member: Make owner, Remove from household, Cancel | new sheet |
| `HouseholdInviteCard` | Invite card on Home, above the top pick | `index` |
| `HouseholdAccept` | Accept: "What about your kitchen?" with Combine with theirs selected | new sheet over Home |
| `HouseholdAcceptBlocked` | Accept while in another shared household: leave it first | new sheet over Home |
| `HouseholdInviteCards` | Two invites at once, one card | `index` |
| `HouseholdInviteCancelled` | The invite was cancelled before they accepted | `index` |
| `HouseholdRemoved` | Next open after being removed: toast on Home | `index` |
| `ListShared` | "Shared with Sam" under the title; "Added by Sam" under others' items | `shop` |
| `KitchenShared` | "Shared with Sam and Alex" under the header | `pantry` |

## 4. Flows

```
Profile > Invite someone > Invite sheet > Send invite > Profile (pending invite + toast)

Home invite card > Accept > What about your kitchen? > Join household > Home (now shared)
                          (skipped when their kitchen is empty)
                 > Accept, already in a shared household > Leave Jordan's household > What about your kitchen?
                 > Decline > confirm alert > card gone

Profile > tap a member (owner only) > Make owner / Remove from household > confirm alert
Profile > Leave household > confirm alert > Profile, household of one
Profile > Leave household as owner with others > alert: make someone owner first
```

With two or more invites, "Review invites" opens a sheet listing each one as a row with Accept, using the same row as the members list.

## 5. New pieces

All built from components that already exist. Nothing new in the theme.

**Household section (Profile).** A `heading` "Household", first on the page, above "Who's cooking?". 12 between the heading and the list, 40 to the next section, like every Profile section.

**Member row.** A row 68 tall: a 40 sand circle with the first initial in `smallb`, then name (`strong`) over email (`small`, muted), then on the right a muted `small` tag ("Owner", "You", or "Owner · You"). In the owner's view, other members' rows are buttons with a muted chevron and open the member sheet. Members see no chevrons and nothing is tappable.

**Pending invite row.** The same row with a paper circle and a muted `Mail` icon, the email over "Invite sent", and an ink underlined "Cancel" link on the right.

**Under the list.** Invite someone (secondary, full width, plus icon), 16 above it. Then the shared note in muted `small`: "You share a kitchen, list, food preferences and cookbook." Then "Leave household" as a clay underlined link, left-aligned. It is a link, not a button, so it never looks like the main action. Hidden when you're alone.

**Full household.** Invite someone at 45% opacity and not tappable, with "Households can have up to 6 people." in muted `small` under it. Say it out loud for screen readers.

**Invite card (Home).** A sand card (`surface`), 16 corners, 20 padding, 14 between its parts, placed above tonight's top pick. The empty-shelf mark at 28 beside the title in `strong`, a muted sentence, then the buttons side by side, each half the width, small size (44 tall): Accept (primary) and Decline (secondary). One card at a time. Two or more invites become one card: "2 household invites" with "Review invites".

**Kitchen choice.** In the Accept sheet: a sentence with both counts, then two radio rows 76 tall, title (`strong`) over a muted line, radio on the right. Combine with theirs is selected by default.

**Member sheet.** The member's row (circle, name, email) at the top, not tappable, then Make owner (secondary), Remove from household (danger), Cancel (quiet).

**Shared lines.** "Shared with Sam" under the My list title and "Shared with Sam and Alex" under the My kitchen header row, muted `small`. Three or more other people: "Shared with Sam, Alex and 2 others". Hidden in a household of one.

**Added by.** On My list, a muted `small` second line "Added by Sam" under items someone else added. Your own items show nothing extra. On a checked item it stays unstruck.

## 6. Words

| Where | Words |
|---|---|
| Solo explainer | Cook with someone? Share your kitchen, list and recipes. |
| Invite sheet title | Invite to your household |
| Invite field helper | Use the email they signed up to Grovr with. |
| Invite note | They'll share your kitchen, list, food preferences and recipes. |
| Invite errors | Check the email address. · That's your own email. · They're already in your household. · Couldn't send. Please try again. |
| Sent toast | Invite sent to {email} |
| Invite card | {Name} invited you to their household · Share a kitchen, shopping list and recipes with {Name}. |
| Two or more | {n} household invites · {Name} and {Name} each invited you. You can join one. |
| Cancelled | This invite was cancelled · {Name} cancelled the invite before you accepted it. |
| Kitchen choice | What about your kitchen? · You have {n} items in your kitchen. {Name}'s household has {n}. |
| Options | Combine with theirs · Your {n} items join the household kitchen. / Use theirs · Yours are set aside and come back if you leave. |
| Blocked | Leave your current household first · You're in {Name}'s household. You can be in one at a time. When you leave, you keep a copy of its kitchen, list and recipes. |
| Removed toast | You're no longer in {Name}'s household. Your kitchen and list are your own again. |
| Full | Households can have up to 6 people. |

Confirmations use the standard phone alert: leaving ("You'll keep a copy of the kitchen, list and recipes."), removing a member, making someone owner, and declining an invite.

## 7. States not drawn

Build these from the patterns above and in `DESIGN.md`:

- **Sending an invite:** the button reads "Sending..." and is disabled.
- **Joining:** Join household shows the button's loading state; the card's Accept does the same while the sheet opens.
- **Errors and offline:** the app's existing patterns ("Couldn't send. Please try again." and the existing Couldn't connect screen).
- **Largest text size:** member rows grow taller and the tag drops under the email. Nothing truncates except emails, which end in an ellipsis.

## 8. Behavior that stays as it is

Every other screen keeps its layout and simply shows the household's data. Out of scope for this version: inviting by phone number, invite links or codes, notifications about list changes, more than one household per person, households larger than 6.
