import test from 'node:test';
import assert from 'node:assert/strict';
import {memberSummary} from '../src/progress.mjs';

const plan=[1,2,3,4].map(day=>({date:`2027-01-0${day}`,references:['a','b']}));
test('member summary respects joined date, today, partial days and recent activity',()=>{
  const checks=[
    {date:'2027-01-01',part:0},{date:'2027-01-01',part:1},
    {date:'2027-01-02',part:0},{date:'2027-01-03',part:0},{date:'2027-01-03',part:1},
  ];
  assert.deepEqual(memberSummary(plan,checks,'2027-01-03','2027-01-02'),{
    completed:1,partial:1,eligible:2,recentCompleted:1,recentTotal:2,streak:1,last:'2027-01-03',
  });
  assert.equal(memberSummary(plan,checks,'2026-12-31','2026-01-01').eligible,0);
});
