# Lift

Live at https://lift.vibgen.com

A lifting log made for the iPhone. Three tabs: Log, Analytics, History. The goal is three muscles a day with at least one exercise each. Two people can use it, each with their own login and their own data.

## What it does

- **Log**: today's count against the goal, a search for any muscle or exercise, then the muscles. The 8 with the highest priority are listed first in rank order; every other muscle follows from A to Z. A muscle logged today gets a tick.
- **The form**: tap a muscle (or an exercise in the search) and fill in one form: date (today unless changed), exercise, weight, reps × sets (8 × 3 unless changed). Tap Log and it is saved. There is no timer and no set-by-set tracking.
- **Last time**: picking an exercise done before shows its last three dates with weight and reps × sets, and fills in the weight used last time. The search and the exercise list show the same line under each exercise.
- **Reference photos and videos**: optional. Under a picked exercise on the form, and on its Analytics page, Add a reference photo or video opens the photo library or the camera. Saved ones show as a strip of thumbnails; tap one to see it full size or delete it. They are kept on that device only and are not synced to the account or put in the export. Photos are saved at 1600 px on the long side; a video can be up to 200 MB.
- **Analytics**: the day streak, goal days in the past week, days logged, muscles per day for the last 14 days against the goal, days each muscle was logged in the last 30 days, and every exercise with its latest top weight and the change since the first time. Tap an exercise for its chart.
- **History**: every day logged, with its muscles. Open a day to change or delete a line, or delete the day.

## Priorities and the goal

Every muscle has a priority score from 0 to 100. The defaults are the ranking in Bulk Focus 2017 (brachioradialis 100, posterior delt 90, serratus 80, anterior and lateral delt 70, calves 60, lower abs 50, and so on). The 8 highest scores make the Priority list on Log. Scores are changed in Profile, Priorities.

A day reaches the goal when it has the set number of different muscles (3 unless changed in Profile). The streak counts days in a row that reached it; today does not break the streak before it is reached.

An entry is stored as that many equal sets, so days logged by earlier versions of the app still open. Where the sets of an old entry differ they are shown in runs, such as "20 lb · 10×1, 22.5 lb · 8×2".

## Files

There is no build step. GitHub Pages serves the files from `main`.

- `index.html`: the page shell
- `styles.css`: all styling. One typeface, Archivo (`archivo.woff2`, bundled, no outside requests)
- `exercises.js`: the body regions, the muscles with their default scores, and the built-in exercise list. Exercises marked `mine` come from Exercises 2018; `star` marks the ones rated 10 there, and `link` is the demo video saved with it
- `core.js`: accounts, saving, sync, the log and its numbers (days, goal, streak, priorities), and the reference photos and videos (IndexedDB database `lift-media`)
- `app.js`: every screen
- `sw.js`: keeps the app opening with no signal
- `manifest.webmanifest`, `icon-180.png`, `icon-512.png`, `icon.svg`: Add to Home Screen
- `CNAME`: tells GitHub Pages which domain to serve

When `styles.css`, `exercises.js`, `core.js` or `app.js` changes, bump the `?v=` number on its tag in `index.html` and in the list at the top of `sw.js`, and bump `CACHE` in `sw.js`.

To add an exercise to the built-in list, add a line to `exercises.js`. To add a muscle, add it to `LIFT_MUSCLES` there with a region and a default score. Exercises typed in the app are saved with the account.

## Accounts and data

Data lives in the Supabase project `lift`. There are no secrets in this repository: the key in `core.js` is a publishable key that can only call the seven `lift_*` functions, and each of those checks the caller's session before it reads or writes anything. The tables sit in a private `lift` schema that the API cannot reach.

- Two accounts at most. The first person to create an account is the owner. Their Profile then shows a one-time invite code for the second person. After that, sign-up is closed.
- The password is stretched on the phone (PBKDF2) before it is sent, and the server stores only a bcrypt hash of that. Eight wrong tries locks a username for 15 minutes.
- There is no reset by email. A forgotten password has to be reset in the database (`lift.users`).
- Each phone keeps a full copy of its user's data, so logging works offline. Changes sync when the phone is back online; if the same workout was edited on two devices, the newer edit wins.
- Priorities, the daily goal and your own exercises are saved in the profile. Workouts made by earlier versions of the app still open: broader muscle names map onto the new muscles, and a workout that was left in progress is closed.

## Add it to the iPhone Home Screen

Open https://lift.vibgen.com in Safari, tap Share, then Add to Home Screen. It then opens full screen like an app.
