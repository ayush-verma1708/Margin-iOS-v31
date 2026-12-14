import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shouldGuardStylusTouch} from '../apps/web/src/shared/stylus-touch-guard.js';
const event=(count,type='stylus')=>({cancelable:true,touches:Array(count).fill({}),changedTouches:[{touchType:type}]});
test('guards stylus contact and lift without a time threshold',()=>{for(let i=0;i<100;i++){assert.equal(shouldGuardStylusTouch(event(1),true),true);assert.equal(shouldGuardStylusTouch(event(0),true),true)}});
test('preserves fingers, multitouch, read mode and noncancelable events',()=>{assert.equal(shouldGuardStylusTouch(event(1,'direct'),true),false);assert.equal(shouldGuardStylusTouch(event(2),true),false);assert.equal(shouldGuardStylusTouch(event(1),false),false);assert.equal(shouldGuardStylusTouch({...event(1),cancelable:false},true),false)});
