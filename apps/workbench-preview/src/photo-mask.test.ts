import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { maskAlpha, type Stroke } from '../nightflight/src/components/PhotoMask';

const png = readFileSync(new URL('../nightflight/src/components/photo/pouch.png', import.meta.url));
const w = png.readUInt32BE(16), h = png.readUInt32BE(20);

it('preserves the automatic hand mask and replays edits and undo on the pouch photo', () => {
  const hand = new Uint8ClampedArray(w*h);
  hand.fill(127);
  const brush: Stroke = {erase:false, radius:12/w, points:[[.1,.5],[.9,.5]]};
  const eraser: Stroke = {erase:true, radius:5/w, points:[[.5,.5]]};
  const middle = w*h/2+w/2;
  const painted = maskAlpha(w,h,[brush],hand);
  expect(painted[middle]).toBe(255);
  expect(painted[middle+11*w]).toBe(255);
  expect(painted[middle+12*w]).toBe(127);
  const edited = maskAlpha(w,h,[brush,eraser],hand);
  expect(edited[middle]).toBe(0);
  expect(edited[middle-10]).toBe(255);
  expect(edited[0]).toBe(127);
  expect(hand[middle]).toBe(127);
  expect(maskAlpha(w,h,[],hand)[middle]).toBe(127);
});

it('handles single dabs, soft edges, normalized scale, and clipped borders', () => {
  const stroke: Stroke = {erase:false, radius:.1, points:[[0,0]]};
  const mask = maskAlpha(10,20,[stroke]);
  expect(mask[0]).toBeGreaterThan(0);
  expect(mask[0]).toBeLessThan(255);
  expect(mask[9]).toBe(0);
  expect(mask[10]).toBe(0);
  expect(maskAlpha(100,200,[stroke])[8]).toBe(255);
});

it('clears automatic and painted areas in a single undoable step', () => {
  const base = Uint8ClampedArray.from([21,22,23,24]);
  const paint: Stroke = {erase:false,radius:.25,points:[[.25,.25]]};
  const clear: Stroke = {erase:true,radius:0,points:[]};
  const edits = [paint,clear];
  expect([...maskAlpha(2,2,edits,base)]).toEqual([0,0,0,0]);
  expect([...maskAlpha(2,2,edits.slice(0,-1),base)]).toEqual([255,22,23,24]);
});
