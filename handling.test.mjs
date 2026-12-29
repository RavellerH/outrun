import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import assert from 'node:assert/strict'
const source=stripTypeScriptTypes(readFileSync('handling.ts','utf8'))
const {Handling}=await import('data:text/javascript,'+encodeURIComponent(source))
const h=new Handling()
function run(v,turn,gas,brake,ticks,loose=false){
 h.reset();h.speed=v
 for(let i=0;i<ticks;i++)h.step(h.speed,h.lateral,turn,gas,brake,false,loose,false)
 return {...h}
}
assert.equal(run(12,0,0,true,240).speed,0)
assert.equal(run(-3,0,0,true,120).speed,0)
assert.equal(run(0,1,0,false,60).rate,0)
assert.ok(run(0,.4,-1,false,100).rate<0)
const left=run(4,.55,1,false,35),right=run(4,-.55,1,false,35)
assert.ok(Math.abs(left.rate+right.rate)<1e-6&&left.rate>0)
const fast=run(22,.85,0,false,50)
assert.ok(fast.rate*fast.speed<9.3)
assert.ok(run(22,.85,0,false,50,true).rate<fast.rate)
assert.ok(run(0,0,1,false,60).speed>2)
h.reset();h.speed=22
for(let i=0;i<60;i++)h.step(h.speed,h.lateral,.6,1,false,true,false,false)
assert.ok(h.drift>.8&&h.rate>0&&h.speed>14)
console.log('PASS: braking, stationary steer, reverse, mirrored turns, grip limits, throttle and handbrake drift')

function coastOnGrade(grade) {
 const car=new Handling()
 car.speed=16
 for(let i=0;i<60;i++) car.step(car.speed,0,0,0,false,false,false,false,grade)
 return car.speed
}
assert.ok(coastOnGrade(-.16)>coastOnGrade(0))
assert.ok(coastOnGrade(.16)<coastOnGrade(0))
