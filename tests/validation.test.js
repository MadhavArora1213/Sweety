import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validDate,validateReading,reportRanges,validateCredentials} from '../server/validation.js';
const good={date:'2026-12-20',slot:'fasting',value:120};
test('valid date checks leap days and impossible dates',()=>{
  assert.equal(validDate('2024-02-29'),true);assert.equal(validDate('2026-02-29'),false);
  assert.equal(validDate('2026-04-31'),false);assert.equal(validDate('2026-4-01'),false);
});
test('glucose validation includes inclusive endpoints, integers and slots',()=>{
  assert.equal(validateReading({...good,value:40},'2026-12-27'),null);
  assert.equal(validateReading({...good,value:600},'2026-12-27'),null);
  for(const value of [39,601,120.1,'120',NaN])assert.match(validateReading({...good,value},'2026-12-27'),/whole number/);
  assert.match(validateReading({...good,value:''},'2026-12-27'),/enter/);
  assert.match(validateReading({...good,date:'2026-12-28'},'2026-12-27'),/future/);
  assert.match(validateReading({...good,slot:'snack'},'2026-12-27'),/slot/);
});
test('report windows handle selected date, leap February and year rollover',()=>{
  assert.deepEqual(reportRanges('2026-10-15'),{daily:['2026-10-15','2026-10-15'],monthToDate:['2026-10-01','2026-10-15'],monthly:['2026-09-01','2026-09-30']});
  assert.deepEqual(reportRanges('2024-03-01').monthly,['2024-02-01','2024-02-29']);
  assert.deepEqual(reportRanges('2026-01-01').monthly,['2025-12-01','2025-12-31']);
});
test('signup requires a valid name, email and bcrypt-safe password',()=>{
  assert.equal(validateCredentials({name:'Demo',email:'demo@example.com',password:'test1234'}),null);
  assert.match(validateCredentials({name:' ',email:'demo@example.com',password:'test1234'}),/name/);
  assert.match(validateCredentials({name:'Demo',email:'bad',password:'test1234'}),/email/);
  assert.match(validateCredentials({name:'Demo',email:'demo@example.com',password:'short'}),/Password/);
});
