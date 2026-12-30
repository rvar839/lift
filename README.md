# Lift

Live at https://lift.vibgen.com

A workout log built around focus areas, made for the iPhone. You pick the areas to train, the app suggests one or two exercises for each, shows what you lifted last time, and tells you what to beat. Two people can use it, each with their own login and their own data.

## What it does

- **Today**: the areas cued for the day, already selected, then every area in sections (forearm, delts, abs and so on). Tap to add or remove, then start.
- **Logging**: each area in the workout shows one or two suggested exercises, or you search for another or type your own. An exercise opens with last time's sets and today's instruction. Weight and reps are filled in, so a set is one tap. A rest timer starts when a set is checked off. A set that beats the same set last time gets an arrow, and records are flagged.
- **Focus**: how much of the priority volume is in for the last 7 days, and every area ranked with its sets against its weekly target. Priorities are edited here.
- **Progress**: a trend for every lift and every focus area, body weight and tape measurements, workouts and weight lifted per week, and records.
- **History**: every workout, with edit, repeat and delete, and a way to log a past workout.

## How the cue works

Every area has a priority score from 0 to 100. The defaults are the ranking in Bulk Focus 2017 (brachioradialis 100, posterior delt 90, serratus 80, anterior and lateral delt 70, calves 60, lower abs 50, and so on). The score does three things:

- **Rank**: areas are ranked by score. Equal scores share a rank.
- **Weekly sets**: 3 sets for a score of 0, rising in a straight line to 14 sets for a score of 100. The top number can be changed in Profile, and any area can be given its own target.
- **Cue**: each area gets a due value: priority × how far short of the weekly target it is over the last 7 days × how recovered it is (0 if trained today, full after 2 or 3 days depending on the area). The cue is the most due areas, with a small penalty for a second area from the same body region so the list is spread out.

A set counts in full for the area it is logged under and as half for the other areas the exercise works.

## How progression works

Every exercise works inside a rep range (10 to 15 for small areas such as forearms, calves, abs and rear delts, 8 to 12 for the rest; each exercise can have its own).

- Below the top of the range on any set: stay at the same weight and add a rep where you can.
- Every set at the top of the range: add the smallest step of weight (2.5 lb under 20 lb, otherwise 5 lb; each exercise can have its own step) and start again from the bottom.
- Three sessions at the same weight without more reps: the app suggests dropping about a tenth and rebuilding, or swapping the exercise.

Estimated one-rep max uses the Epley formula: weight × (1 + reps / 30). A session counts as having beaten the one before if its best estimated one-rep max is higher, or it did more total work at the same top weight or heavier.

## Files

There is no build step. GitHub Pages serves the files from `main`.

- `index.html`: the page shell
- `styles.css`: all styling. One typeface, Archivo (`archivo.woff2`, bundled, no outside requests)
- `exercises.js`: the body regions, the focus areas with their default scores, and the built-in exercise list. Exercises marked `mine` come from Exercises 2018; `star` marks the ones rated 10 there, and `link` is the demo video saved with it
- `core.js`: accounts, saving, sync and the training maths (cue, targets, progression)
- `app.js`: every screen
- `sw.js`: keeps the app opening with no signal
- `manifest.webmanifest`, `icon-180.png`, `icon-512.png`, `icon.svg`: Add to Home Screen
- `CNAME`: tells GitHub Pages which domain to serve

When `styles.css`, `exercises.js`, `core.js` or `app.js` changes, bump the `?v=` number on its tag in `index.html` and in the list at the top of `sw.js`, and bump `CACHE` in `sw.js`.

To add an exercise to the built-in list, add a line to `exercises.js`. To add a focus area, add it to `LIFT_MUSCLES` there with a region and a default score. Exercises typed in the app are saved with the account.

## Accounts and data

Data lives in the Supabase project `lift`. There are no secrets in this repository: the key in `core.js` is a publishable key that can only call the seven `lift_*` functions, and each of those checks the caller's session before it reads or writes anything. The tables sit in a private `lift` schema that the API cannot reach.

- Two accounts at most. The first person to create an account is the owner. Their Profile then shows a one-time invite code for the second person. After that, sign-up is closed.
- The password is stretched on the phone (PBKDF2) before it is sent, and the server stores only a bcrypt hash of that. Eight wrong tries locks a username for 15 minutes.
- There is no reset by email. A forgotten password has to be reset in the database (`lift.users`).
- Each phone keeps a full copy of its user's data, so logging works offline. Changes sync when the phone is back online; if the same workout was edited on two devices, the newer edit wins.
- Priorities, targets, rep ranges, your own exercises and body measurements are saved in the profile. Workouts made by the first version of the app still open: its broader muscle names map onto the new areas.

## Add it to the iPhone Home Screen

Open https://lift.vibgen.com in Safari, tap Share, then Add to Home Screen. It then opens full screen like an app.
