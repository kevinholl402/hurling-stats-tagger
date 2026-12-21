# Hurling Stats Tagger

Use it at https://kevinholl402.github.io/hurling-stats-tagger/ (Chrome or Edge). Click **Install app** in the top bar to add it to your computer.

Post-match hurling stats from video: watch the match, **say what happened and tap where it happened** on the pitch. The app pairs each spoken call with the nearest tap, stamps it with the video time, and builds team and player stats.

## Use it

Open `dist/index.html` in **Chrome or Edge** (speech recognition needs one of those). Everything stays in your browser; nothing is uploaded except the speech, which the browser sends to its own speech service.

1. **Setup:** name the teams, paste the team sheets (`1 Darach Fahy`, one per line), choose what you're tracking (one team in full, or both), say which way each team attacks in the 1st half, and choose the match video.
2. **Tag video:** start the microphone, play the video, and for each event say the player and the action (“Gillane point”, “number 9 wide”, “Fahy puckout lost”, “Lynch turnover”, “Byrnes point free”) and tap the pitch. Pause whenever you like. Say “scratch that” to remove the last tag. Leave and come back, and the video picks up where you were. If you'd rather not talk, pick a button first and then tap.
3. **Review:** press **Check next** and each moment plays by itself; Enter accepts it and moves on. You can also fix the player or action, move a dot, add missed events.
4. **Stats:** team comparison, match flow (running score, runs, points by spell), player table, shot map and puckouts, by half or full match. Export to a spreadsheet (CSV) or save the match file to share or back up.

Keyboard while tagging: Space plays and pauses; arrow keys skip 5 seconds (Shift for 1); M mutes. In Review: Enter accepts and moves on, N next, W watch again, Ctrl+Z undo.

## How a call is understood

`src/lib/parse.ts` reads each call: the action from keywords (point, wide, goal, puckout won/lost, turnover, hook, block, tackle, free won…), the source of a score (free, 65, sideline, penalty), and the player from a surname on the team sheet (allowing small mishearings) or a jersey number. A team tracked at team level keeps only score, wides and puckouts. Anything unclear is marked to check in Review.

The mic is meant to stay on all half, so two calls said in one breath are split (“Gillane point Quaid puckout lost”), and talk with no player, team or action in it is not logged unless a tap has no better call. When teammates share a surname the app asks which one instead of guessing.

Calls and taps pair if they're within 6 seconds of each other, in either order (`src/lib/pair.ts`).

## Develop

```
npm install
npm run dev      # local server
npm test         # unit tests
npm run build    # single self-contained dist/index.html
```

## Video sources

- A video file on your computer, or
- A YouTube link (Public or Unlisted; Private videos will not play in other apps). The link is saved with the match. YouTube links only play when the app is opened from its web address.
- Hudl and similar sites do not allow other apps to play their videos: download the match and choose the file.
