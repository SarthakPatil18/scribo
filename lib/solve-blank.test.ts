import assert from "node:assert/strict";
import { solveBlank } from "./solve-blank.ts";

assert.equal(solveBlank("3x+2=8"), "2");
assert.equal(solveBlank("3x + 2 = 8"), "2");
assert.equal(solveBlank("2+3"), "5");
assert.equal(solveBlank("2+3="), "5");
assert.equal(solveBlank("10/2="), "5");
assert.equal(solveBlank("x=(8-2)/3"), "2");
assert.equal(solveBlank("2x+1=3x-4"), "5");
assert.equal(solveBlank("8-3*2"), "2");
assert.equal(solveBlank("(8-2)/3"), "2");
assert.equal(solveBlank("3(x+1)=15"), "4");
assert.equal(solveBlank("1/2+1/2"), "1");
assert.equal(solveBlank("2"), null);
assert.equal(solveBlank("not maths"), null);

console.log("solve-blank ok");
