import { describe, expect, it } from 'vitest';
import { FRAMES, PAGE_TURNS, motionHeading } from './frames-headings.mjs';

// `pnpm frames:check` (#4): each motion's heading names the frames its rows really cover. One run records FRAMES
// rAF gaps; the Page Turns forward and back rows join PAGE_TURNS runs, so their headings count FRAMES × PAGE_TURNS.

describe('motionHeading', () => {
  it('says 120 frames for the Page Turns forward and back while PAGE_TURNS is 2', () => {
    expect(PAGE_TURNS).toBe(2);
    expect(FRAMES).toBe(60);
    expect(motionHeading('forward')).toMatch(/\bover 120 frames\b/);
    expect(motionHeading('back')).toMatch(/\bover 120 frames\b/);
    expect(motionHeading('forward')).toMatch(/^Page Turns forward/);
    expect(motionHeading('back')).toMatch(/^Page Turns back/);
  });

  it('says 60 frames for the Opening and the Cover Turn', () => {
    expect(motionHeading('opening')).toMatch(/\bover 60 frames\b/);
    expect(motionHeading('cover')).toMatch(/\bover 60 frames\b/);
    expect(motionHeading('opening')).toMatch(/^Opening/);
    expect(motionHeading('cover')).toMatch(/^Cover Turn/);
  });
});
