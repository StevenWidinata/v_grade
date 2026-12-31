# Vgrade

Live at https://vgrade-one.vercel.app

A grade calculator for college. Type in each assignment, mid and final score, and it works out the grade per course, the IPS per semester and the IPK overall. Each press on a toothpaste tube squirts out one course as a pill you can drag, throw and click.

Colours carry meaning. Each semester has a flavour (lemon, aqua, mint, with bubblegum for all of them) that floods the page when you pick it, and each course keeps its subject's colour from its pill to its row of scores. The bar in a row has one piece per score, as wide as its weight. At the bottom, a slider shows which grade a total earns.

## Run it

```
npm install
npm run dev
```

`npm test` checks the grade maths. `npm run build` makes the production build.

Every push to `main` deploys to the live site through Vercel.

## How grades are worked out

- Score times weight, added up, then rounded up to a whole number and matched to the grade table.
- IPS and IPK are averages of the grade points, weighted by SCU.
- A blank score means it is not out yet. A course counts toward the IPK once all its scores are in.

## More semesters and courses

The plus next to the semester numbers adds the next semester, and **Add a course** adds one to the semester you are in, with its SCU, its scores and their weights. Added courses are saved with your scores: in your account when you are signed in, in the browser when you are not. The first three semesters are built in and can't be edited on the site.

## What do I need on the final

While a course still misses a score, pick a grade next to **Aim for**. It works out the lowest whole score that gets there on whatever is not in yet, using the same rounding as the grade itself. Aims are not saved.

## A friend's scores

**A friend's** at the top switches to a blank set of scores for someone else. They live in the page's memory only: never in the browser's storage, the account or the network, and they are gone when the page closes. Your own scores stay as they are. `/?friend=1` opens straight into it.

## Personal scores

Scores never go in this repo. `private/` is git-ignored, and `private/scores.json` is only read by the local dev server, so it cannot end up in a build. Courses and weights live in `src/data/curriculum.json`.

## Plan

1. Calculator and tube (done)
2. Login and saving to a database (done)
3. Friend mode, nothing saved (done)
4. More semesters, custom courses, "what do I need on the final" (done)
5. Launch (done)
