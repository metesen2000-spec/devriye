import test from "node:test";
import assert from "node:assert/strict";
import {parseMgrs10m,positionToMgrs10m,isPositionInsideMgrs10m,assessGpsForGrid,normalizeMgrs} from "../src/geo.js";

test("MGRS normalize removes spaces and separator",()=>{
  assert.equal(normalizeMgrs("35 SMD 2344-2946"),"35SMD23442946");
});

test("10 m MGRS grid accepts four digits per axis and rejects other precision",()=>{
  const grid=positionToMgrs10m(29.06755082,63.98862388);
  const parsed=parseMgrs10m(grid);
  assert.equal(parsed.canonical,grid);
  assert.equal(parsed.easting.length,4);
  assert.equal(parsed.northing.length,4);
  assert.throws(()=>parseMgrs10m(grid.slice(0,-2)),/10 metre hassasiyet/);
});

test("position in generated MGRS square is accepted",()=>{
  const grid=positionToMgrs10m(29.06755082,63.98862388);
  const result=isPositionInsideMgrs10m(grid,29.06755082,63.98862388);
  assert.equal(result.inside,true);
});

test("GPS accuracy above 10 m requires manual confirmation but outside grid is rejected",()=>{
  const grid=positionToMgrs10m(29.06755082,63.98862388);
  const uncertain=assessGpsForGrid(grid,{longitude:29.06755082,latitude:63.98862388,accuracy:18});
  assert.equal(uncertain.accepted,false);
  assert.equal(uncertain.requiresManual,true);
  const outside=assessGpsForGrid(grid,{longitude:29.2,latitude:63.9,accuracy:4});
  assert.equal(outside.accepted,false);
  assert.equal(outside.requiresManual,false);
});

test("user supplied MGRS example is accepted at 10 m precision",()=>{
  const parsed=parseMgrs10m("35 SMD 2344-2946");
  assert.equal(parsed.canonical,"35SMD23442946");
  assert.equal(parsed.easting.length,4);
  assert.equal(parsed.northing.length,4);
});
