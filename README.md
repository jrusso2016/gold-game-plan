# Golf Game Plan

A personal, offline-friendly golf strategy app for iPhone Safari and desktop. Pick a course and tee, and every hole shows a game plan built from **your own club distances**, aiming to leave your favorite approach yardage (default **90–120 yards**).

The app includes John's five original courses plus Kinderlou Forest, version 3 adds four Emerald Coast, Florida courses, and version 4 adds Jefferson Country Club in Monticello, Florida:

| Course | Location | Tees |
| --- | --- | --- |
| Stone Creek | Valdosta, GA | White, Blue, Gold (18 hole names) |
| Quitman CC | Quitman, GA | White, Black, Yellow |
| Moody Quiet Pines | Moody AFB, GA | White, Blue |
| Francis Lake | Lake Park, GA | White, Blue, Gold |
| Circlestone (Adel) | Adel, GA | White, Blue |
| Kinderlou Forest | Valdosta, GA — 4005 Bear Lake Rd | White, Blue, Gold, Green |
| Rocky Bayou CC | Niceville, FL — 600 Golf Course Dr | White, Black, Blue, Gold, Red, Teal |
| Shalimar Pointe | Shalimar, FL — 302 Country Club Rd | White, Black, Blue, Green, Gold |
| Blackwater Golf Club | Crestview, FL — 4927 Antioch Rd | White, Blue, Gold, Red |
| Gator Lakes Golf Course | Hurlburt Field, FL — 403 Walkup Way | White, Blue, Gold, Red |
| Jefferson Country Club | Monticello, FL — 748 Boston Hwy | Blue, Gold, Red |

Francis Lake keeps the original Par 3 / Par 5 on holes 4 and 5. Some older scorecards list those holes as Par 4 / 4, and any hole can be edited in the app.

## Files

- `index.html`, `styles.css`, `js/*.js`, `assets/` — the GitHub Pages site (no build step).
- `offline-single-file.html` — the same app in one file, with the logos embedded, for opening directly in Safari with no internet.
- `src/` — the Cloudflare Worker behind `/api/` (not published as files). `js/osm.js` is used by both the site and the Worker.
- `sw.js` — opens the site with no signal.

## Put it on GitHub Pages

1. Create a repository (for example `gold-game-plan` or `golf-game-plan`) and upload these files to the **root** of the `main` branch: `index.html`, `styles.css`, `js/`, `assets/`, `README.md`. You can also upload `offline-single-file.html`.
2. On GitHub open the repository, then **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Choose branch **main** and folder **/ (root)**, then click **Save**.
5. Wait a minute or two and refresh. The live link appears at the top of that page, like `https://jrusso2016.github.io/gold-game-plan/`.
6. Share that link with your buddies. Each person's club distances are saved only on their own phone.

## Add to the Home Screen on iPhone

1. Open the GitHub Pages link in **Safari**.
2. Tap the **Share** button (square with an arrow).
3. Scroll down and tap **Add to Home Screen**.
4. Tap **Add**. The Golf Plan Bigfoot icon appears on the Home Screen and opens full screen.

To use the offline file instead: save `offline-single-file.html` to the Files app, open it in Safari, and use Share → Add to Home Screen. Everything, including logos, is inside that one file.

## My Clubs

On the first visit the app asks each player to enter their own distances. You can always open **My Clubs** later.

- **Target striking distance club**: default 52° Wedge, about 100 yards. It sets the target approach window, default 90–120 yards, and you can edit the min and max.
- **100-yard punch shot club**: default PW, full carry about 120, punch about 100. The app shows the full-vs-punch gap (120 − 100 = 20 yards). You can override the gap.
- **Full bag**: starter defaults based on John's numbers. Edit them to match your swing. Each club has an **In Bag** switch, **Full** yards, and an optional **Punch** yards value. If Punch is blank, punch = full − gap. You can add or delete clubs.
- **Quick Wizard**: enter Driver and 7-iron distances, choose the striking club and the 100-yard punch club, and the rest of the bag is estimated.
- **Export / Import Bag JSON**, **Reset to Defaults**, and an optional player name.

Everything is stored in the browser's `localStorage` on that device.

## How the game plan works

- **Par 4**: checks each in-bag tee club and picks the one that leaves the approach inside your window, closest to your striking club. A safe alternate is shown when another club also fits. On long par 4s it recommends the longest tee club and the exact second shot, with a punch option when Into Wind or Low Punch is selected.
- **Par 5**: builds a three-shot plan (tee club → layup club → approach in your window). If two long clubs can reach the green, it adds an optional "Aggressive 2-shot line".
- **Par 3**: picks the closest full-shot club and shows a punch option. Into Wind treats the hole as about 10% longer, Downwind about 8% shorter, and Low Punch leads with the punch shot.

## Courses and upload

Open **Courses** to edit any hole's par, yardage, or name, restore a built-in course to its default, add a course manually, upload a scorecard, or export a full backup.

### CSV import format

One row per hole. The first row is the header:

```csv
hole,par,name,White,Blue,Gold
1,4,,330,350,290
2,5,,510,519,466
3,4,Optional hole name,350,390,303
```

- `hole` is 1–18, `par` is 3, 4, or 5, and `name` can be blank.
- Each tee column holds that tee's yardage. You can add, remove, or rename tee columns (for example `Black` or `Yellow`).
- A scorecard laid out sideways (rows for Hole, Par, and each tee, columns for holes 1–18) also imports.
- Use **Download Sample CSV** in the app for a ready-made example.

### JSON import format

A single course:

```json
{
  "name": "My Course",
  "location": "Valdosta, GA",
  "pars": [4,5,4,5,3,4,4,3,4,4,5,4,4,5,3,4,3,4],
  "names": ["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""],
  "tees": {
    "White": [330,510,350,504,110,352,266,138,371,336,476,358,363,463,151,363,146,394],
    "Blue": [350,519,390,591,142,365,306,148,403,359,512,378,401,492,180,395,164,384]
  }
}
```

A list of courses, or a **full backup** file made with **Export Full Backup (JSON)**, also imports. A backup restores clubs, course edits, custom courses, and hole notes.

## Course logos

Course logos are shown for identification. They were sourced from the courses' official websites:

- Stone Creek: https://www.gagolf.com
- Francis Lake: https://francislakegolfclub.com
- Kinderlou Forest: https://kinderlou-golf.com
- Circlestone (Adel): https://circlestonegolfclub.com
- Quitman CC: https://quitmancountryclub.wixsite.com/quitmancountryclub

- Rocky Bayou CC: https://www.rockybayoucc.com
- Shalimar Pointe: https://shalimarpointe.com
- Blackwater Golf Club: https://golfatblackwater.com
- Gator Lakes Golf Course: https://myhurlburt.com/gator-lakes-golf-course/
- Jefferson Country Club: https://jeffersoncountryclubflorida.com/

Moody Quiet Pines has no public standalone logo file, so the app shows a simple placeholder pine-and-flag "QP" monogram. It is not an official Moody AFB or Quiet Pines logo.

The app interface uses only shades of blue and neutral colors so it stays easy to read for colorblind golfers. The logos themselves keep their original artwork.

## Find, scan and crew tools (version 7)

- **Find any course** (home page and Courses tab): searches OpenStreetMap by phone location, city or ZIP, 10 to 50 miles. Results are marked **In the app**, **Scorecard ready** (a golfer entered it) or **No scorecard yet**. No passcode needed. A link ending in `#course=cc-...` opens a shared scorecard on any phone.
- **Add a scorecard**: photograph the card or type it in. The reader leaves anything it can't read blank. Every par and every yardage must be filled in and the "I checked these numbers" box ticked before it saves, either for everyone or only on that phone. Shared cards are always labeled user-entered.
- **Crew tools** need the crew passcode, asked for once and kept in that browser's `localStorage`: card reading, saving for everyone, **Say it instead** in the Add Score window, **Ask the caddie** on the Hole tab, and **Round recap**, **Play together** and **Cloud backup** on the Scorecard tab.
- **No signal**: `sw.js` keeps a copy of the site on the phone. It always tries the network first. When you add a file the site needs, add it to `CORE` in `sw.js` and raise the number in `CACHE`.
- `offline-single-file.html` is still the version 6 app, without these tools.

| Route | Passcode | What it does |
| --- | --- | --- |
| `GET /api/nearby-courses?lat=&lon=&radiusMiles=` or `?q=` | no | Courses near a point or place, merged with saved scorecards. The app adds `&map=saved` first, then asks the map servers from the phone, then from here |
| `GET /api/courses?q=`, `GET /api/courses/:id` | no | Find or read a shared scorecard |
| `POST /api/courses` | yes | Save a confirmed scorecard. 409 with `code: "exists"` if there is one; send `replaceId` to replace it |
| `POST /api/live-rounds/:code/entries` | yes | One phone's scores in a shared round |

## Notes

- Yardages come from scorecards and can change. Confirm current yardages at the course.
- Kinderlou Forest data is from a public scorecard. Verify it on the course.
- The four Emerald Coast courses use public scorecard data. Verify it on the course.
- Jefferson Country Club is a 9-hole split-tee course played as 18 holes. Its 18-hole Blue, Gold, and Red yardages, pars, handicaps, and men's ratings/slopes come from the published 18-hole scorecard on TheGrint (https://thegrint.com/golf-courses/us/florida/jefferson-country-club/jefferson-country-club), GolfPass (https://www.golfpass.com/travel-advisor/courses/2240-jefferson-country-club/scorecard-and-layout), and Grassy (https://www.grassy.golf/courses/jefferson-country-club-us-fl/scorecard). The men's 18-hole ratings and slopes match the Florida State Golf Association listing (https://www.fsga.org/Club/Detail/85081165-acb8-461a-b74a-c69284a32271): Blue 70.1/136, Gold 65.6/122, Red 63.9/118. Holes 10–18 use the published split-tee yardages, which differ from holes 1–9. The club website lists the single 9-hole loop as White 3,124 yards and Red 2,645 yards. Verify it on the course.
- Jefferson Country Club's banner and Courses card carry the line: Home of David "Big Daddy" Jackson!

## Scorecard (version 2)

A **Scorecard** tab keeps score for every hole on every course, including uploaded and edited courses.

- Scores and putts are picked from dropdowns, so the iPhone keyboard never pops up. The Hole View has a **Hole Score** card, and each row in **All 18** has its own score dropdown.
- One player ("Me", or your name from My Clubs) is the default. Use **+ Add Player** for up to 4 players, rename anyone inline, and remove extra players.
- **Track putts** adds an optional putts dropdown per hole.
- Each course keeps its own in-progress round, so looking at another course does not erase it. **New / Clear Round** asks for confirmation inline and does not touch Past Rounds or your clubs.
- **Save Round to History** stores a snapshot (date, course, tee, pars, yardages, and each player's scores). Past rounds expand to hole-by-hole detail and can be deleted.
- **Copy / Share Scorecard** shares a plain-text summary, or copies it to the clipboard.
- Score marks use shapes and small blue icons instead of colors: trophy = hole in one (1), snowman = 8, white flag = 10 or more, crown = albatross, eagle, bird = birdie, hockey stick = 7, plain number = par, single square = bogey, double square = double bogey, rain cloud = triple bogey or worse. The stroke number is always kept in the totals.
- Full backups now include active rounds and Past Rounds. Older version 1 backups still import and leave scorecard data alone.

## Add Score modal (version 5)

The quick score dropdowns still work everywhere. Each hole also has a **Log** button that opens the **Add Score** modal for that hole and player:

- **Hole View:** **+ Log Score** (or **Edit Score**) under the hole's score dropdown, one per player.
- **All 18:** a small **Log** button under each hole's score dropdown (for the first player; other players log from Hole View or the Scorecard).
- **Scorecard:** a **Log** button beside each player's dropdown on phones, or a **•••** button under the dropdown in the desktop table.

Inside the modal (header shows hole, par, yardage, and player name):

- **Strokes (before penalties)** and optional **Putts** are dropdowns, so nothing needs typing. A hole with no score starts at **—**, and **Save Score** stays off until strokes are picked, so a stray tap never logs a par. A score already picked from a quick dropdown is filled in as the strokes.
- **Tee Shot** tick boxes: **Fairway / Left / Right** on par 4s and par 5s, **Green / Left / Right** on par 3s. Only one can be ticked; tap it again to untick.
- **Hazards & Penalties** tick boxes, each with a **− / +** counter once ticked:
  - **Sand (Bunker):** +0, tracked as a stat only.
  - **Water (Penalty Area):** +1 stroke each.
  - **OB (Out of Bounds):** +2 strokes each by default (stroke and distance, drop or re-tee). If you already counted the re-tee swing in your strokes, switch the **OB rule** to **+1 penalty only**. The choice is remembered on this device.
- The **Final score** box updates live, for example `Base 4 + Water (+1) + OB (+2) = 7`, with the score icon and name. The saved score is always this final score, so totals, icons, and history use it.
- **Clear Hole** removes that player's score, putts, and details for the hole. **Cancel**, the ✕, Escape, or tapping outside closes without saving.

Logged details show as small tags on the hole (`FW`, `G`, `L`, `R`, `S`, `W+1`, `OB+2`). If you later change a quick dropdown on a hole with details, the final score follows the dropdown: the tee shot and sand stay, and the penalties stay if they still fit under the new score. Otherwise the penalties are cleared so the strokes before penalties plus penalties always equal the score.

The **Round Stats** card on the Scorecard tab shows, per player, Fairways hit, Par 3 Greens hit, Misses left/right, Sand, Water, OB, and penalty strokes. **Copy / Share Scorecard** adds a stats line for each player with logged details, and **Save Round to History** keeps every hole's details. Rounds and backups from earlier versions load as before.

## Landing page (version 6)

Opening the app now shows a **landing page** first instead of jumping straight into a course:

- **Intro:** the Golf Game Plan icon and title, a short explanation (a phone-friendly course strategy planner and scorecard built around your own club distances and the 90–120 yard approach window), and four **What you can do** cards: Plan every hole, Log scores fast, Track stats & history, and Saved on your phone.
- **Pick a course to start:** all courses appear as cards grouped by **Valdosta / South GA**, **Monticello / Big Bend, FL**, and **Emerald Coast, FL**, with filter pills (**All**, **Valdosta / South GA**, **Monticello, FL**, **Emerald Coast, FL**). A **My Courses** group and pill appear only if you added custom courses. Each card shows the course logo, name, location, par, default-tee yardage, and number of tees. Jefferson Country Club's card shows **Home of David "Big Daddy" Jackson!** Tap a card to open that course's hole-by-hole plan.
- **Continue / Resume:** if this device already has a saved course, a **Continue [Course]** button appears in the hero. If a round is in progress (at least one score saved), it becomes **Resume [Course]** and shows the hole you were on. Tapping it jumps straight back in.
- **Set Up My Clubs / Edit My Clubs:** opens the My Clubs tab directly.
- **Home:** a **Home** button at the top of the planner returns to the landing page from any tab. The five tabs and the Course dropdown work as before.

The address uses the part after the # so Safari's Back and Forward buttons move between the landing page and a course. A direct link ending in #course= followed by a course id (for example #course=jefferson-cc) opens that course directly. Picking a course from the landing page opens the plan right away without the welcome pop-up; first-time players still see the gentle **Set up your own club distances** banner, and the landing page has **Set Up My Clubs**. When you come back to a course from the landing page, the tee you last used on that course is restored.
