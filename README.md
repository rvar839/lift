# Lift

Live at https://lift.vibgen.com

A workout log for building muscle, made for the iPhone. Two people use it, each with their own login and their own data.

## What it does

- **Today**: the day's planned muscles, one button to start, the week at a glance, and the muscles that are furthest behind.
- **Logging**: pick muscles, pick exercises, set a location. Each exercise opens with last time's sets and a suggestion. Weight and reps are filled in, so a set is one tap. A rest timer starts when a set is checked off. Records are flagged as they happen.
- **Muscles**: sets per muscle for the week against a target, when each muscle was last trained, and a weekly split (which muscles on which day).
- **Progress**: a one-line verdict, a trend for every lift (estimated one-rep max), workouts and weight lifted per week, and recent records.
- **History**: every workout, with edit, repeat and delete, and a way to log a past workout.

New exercises start at 3 sets of 8. The app suggests more weight once every set reaches the target reps (5 lb, or 2.5 kg). Both defaults can be changed in Profile, and each exercise can have its own target reps.

A set counts in full for an exercise's main muscle and as half for the muscles that assist. Estimated one-rep max uses the Epley formula: weight × (1 + reps / 30).

## Files

There is no build step. GitHub Pages serves the files from `main`.

- `index.html`: the page shell
- `styles.css`: all styling. One typeface, Archivo (`archivo.woff2`, bundled, no outside requests)
- `exercises.js`: the muscle groups and the built-in exercise list
- `core.js`: accounts, saving, sync and the training maths
- `app.js`: every screen
- `sw.js`: keeps the app opening with no signal
- `manifest.webmanifest`, `icon-180.png`, `icon-512.png`, `icon.svg`: Add to Home Screen
- `CNAME`: tells GitHub Pages which domain to serve

When `styles.css`, `exercises.js`, `core.js` or `app.js` changes, bump the `?v=` number on its tag in `index.html` and in the list at the top of `sw.js`, and bump `CACHE` in `sw.js`.

## Accounts and data

Data lives in the Supabase project `lift`. There are no secrets in this repository: the key in `core.js` is a publishable key that can only call the seven `lift_*` functions, and each of those checks the caller's session before it reads or writes anything. The tables sit in a private `lift` schema that the API cannot reach.

- Two accounts at most. The first person to create an account is the owner. Their Profile then shows a one-time invite code for the second person. After that, sign-up is closed.
- The password is stretched on the phone (PBKDF2) before it is sent, and the server stores only a bcrypt hash of that. Eight wrong tries locks a username for 15 minutes.
- There is no reset by email. A forgotten password has to be reset in the database (`lift.users`).
- Each phone keeps a full copy of its user's data, so logging works offline. Changes sync when the phone is back online; if the same workout was edited on two devices, the newer edit wins.

To add an exercise to the built-in list, add a line to `exercises.js`. Anyone can also create their own exercises inside the app; those are saved with their account.

## Add it to the iPhone Home Screen

Open https://lift.vibgen.com in Safari, tap Share, then Add to Home Screen. It then opens full screen like an app.
