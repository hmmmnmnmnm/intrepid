import assert from 'node:assert/strict'
import test from 'node:test'
import {pressureLevel,createPressureLights} from '../pressure.mjs'

test('crew alarms follow the seam and respect reduced motion, including saved watches',()=>{
  const s={view:'walk',time:100,damage:{repair:0}}
  assert.equal(pressureLevel(s),0)
  s.damage.breach=true
  const steady=pressureLevel(s,true),pulse=pressureLevel(s,false)
  s.time+=.7
  assert.equal(pressureLevel(s,true),steady)
  assert.notEqual(pressureLevel(s,false),pulse)
  s.view='cockpit'
  s.damage.isolated=true
  const clamped=pressureLevel(s)
  assert.ok(clamped>0&&clamped<steady)
  s.damage.repair=.96
  assert.ok(pressureLevel(s)<clamped)
  s.view='chase'
  assert.equal(pressureLevel(s),0)
  s.view='walk'
  s.voyage={outside:true}
  assert.equal(pressureLevel(s),0)
})

test('the existing interior finish takes one uniform, with no changes to displays or exterior',()=>{
  class RGB{
    constructor(r,g,b){this.setRGB(r,g,b)}
    clone(){return new RGB(this.r,this.g,this.b)}
    setRGB(r,g,b){Object.assign(this,{r,g,b})}
  }
  const strip={name:'whiteL.001',color:new RGB(6,7,8),isMeshBasicMaterial:true}
  const display={...strip,name:'lcd.console4',color:new RGB(6,7,8)}
  const compile=function(shader){shader.uniforms.lamp=this.name}
  const key=()=>'intrepid-finish'
  const standard={name:'paint',isMeshStandardMaterial:true,onBeforeCompile:compile,customProgramCacheKey:key}
  const hull={...standard,defines:{AIRFRAME:1}}
  const api=createPressureLights({traverse(f){
    f({isMesh:true,material:strip})
    f({isMesh:true,material:[standard,hull,strip,display,standard]})
  }})
  const shader={uniforms:{},fragmentShader:'#include <lights_fragment_end>'}
  standard.onBeforeCompile(shader)
  assert.equal(shader.uniforms.lamp,'paint')
  assert.equal(hull.onBeforeCompile,compile)
  assert.equal(shader.uniforms.alarmLevel.value,0)
  assert.equal(shader.fragmentShader.match(/uniform float alarmLevel/g)?.length,1)
  assert.match(shader.fragmentShader,/#include <lights_fragment_end>/)
  const active=standard.customProgramCacheKey()
  api.set(.96)
  assert.equal(shader.uniforms.alarmLevel.value,.96)
  assert.equal(standard.customProgramCacheKey(),active)
  assert.ok(strip.color.g<1&&strip.color.b<1)
  assert.deepEqual(display.color,new RGB(6,7,8))
  api.set(0)
  assert.deepEqual(strip.color,display.color)
  api.set(1)
  api.dispose()
  assert.deepEqual(strip.color,display.color)
  assert.equal(standard.onBeforeCompile,compile)
  assert.equal(standard.customProgramCacheKey,key)
})
