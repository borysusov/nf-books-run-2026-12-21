// The headings `pnpm frames:check` prints over each motion's rows (#4): each names the frames its rows really cover.

export const RUNS = 3; // runs of each motion per Book and size: one stall can be chance, the same one three times is not
export const PAGE_TURNS = 2; // forward, then as many back: a short run of each, after the Cover Turn
export const FRAMES = 60; // rAF gaps one run of a motion records

/** What each motion's rows measure, keyed as `measure()` returns them. */
export const MOTIONS = {
  opening: 'Opening: a tap on a Shelf Cover',
  cover: 'Cover Turn: ArrowRight on a closed Book',
  forward: `Page Turns forward: ${PAGE_TURNS} ArrowRight after the Cover Turn, the longest gap of any and their frames added`,
  back: `Page Turns back: ${PAGE_TURNS} ArrowLeft after those, the longest gap of any and their frames added`,
};

/** The frames one row of `motion` covers: the Page Turns rows join PAGE_TURNS runs of FRAMES each. */
export const recorded = (motion) => (motion === 'forward' || motion === 'back' ? FRAMES * PAGE_TURNS : FRAMES);

/** The heading over `motion`'s rows. */
export const motionHeading = (motion) =>
  `${MOTIONS[motion]}; rAF gaps over ${recorded(motion)} frames, ${RUNS} runs per Book`;
