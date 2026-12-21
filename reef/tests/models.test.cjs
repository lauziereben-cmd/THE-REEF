const test=require("node:test"),assert=require("node:assert/strict");
const {animal,scenery}=require("../static/reef-3d.js");
test("every reef species has finite, nonempty triangulated 3D geometry",()=>{
  for(const name of "shark dolphin manta marlin turtle cuttlefish octopus jellyfish remora coral moray school".split(" ")){
    const m=animal(name);assert.ok(m.data.length>900,name);assert.equal(m.data.length%27,0,name);assert.ok(m.data.every(Number.isFinite),name);
  }
});
test("reef scenery provides bounded finite geometry",()=>{
  const m=scenery();assert.ok(m.data.length>10000);assert.equal(m.data.length%27,0);assert.ok(m.data.every(Number.isFinite));assert.ok(m.data.length<10000000);
});
