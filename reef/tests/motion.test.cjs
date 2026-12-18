const assert=require("node:assert/strict");
const test=require("node:test");
const {cameraBounds,position,habitats}=require("../static/reef-motion.js");
test("camera pan never reveals beyond reef boundaries",()=>{
  assert.deepEqual(cameraBounds(1,100,-100,800,400),{zoom:1,x:0,y:0});
  assert.deepEqual(cameraBounds(2,999,-999,800,400),{zoom:2,x:400,y:-200});
  assert.deepEqual(cameraBounds(9,0,0,800,400),{zoom:2.5,x:0,y:0});
});
test("species swim in separate bounded habitats",()=>{
  for(const name of Object.keys(habitats)){
    const [cx,cy,rx,ry]=habitats[name];
    for(let t=0;t<120;t+=.25){
      const p=position(name,t);
      assert.ok(Math.abs(p.x-cx)<=rx+.0001,name);
      assert.ok(Math.abs(p.y-cy)<=ry+.61,name);
      assert.ok([1,-1].includes(p.facing),name);
    }
  }
  assert.equal(position("coral",0).x,position("coral",40).x);assert.equal(position("coral",0).y,position("coral",40).y);
});
