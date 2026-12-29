import {dayStatus} from '../server/domain.mjs';

export function memberSummary(plan,checks,today,joined){
  const eligible=plan.filter(day=>day.date<=today&&day.date>=joined);
  const completed=eligible.filter(day=>dayStatus(day,checks)==='complete');
  const partial=eligible.filter(day=>dayStatus(day,checks)==='partial');
  const recent=eligible.slice(-7);
  let streak=0;
  for(let index=eligible.length-1;index>=0;index--){
    if(dayStatus(eligible[index],checks)!=='complete')break;
    streak++;
  }
  const last=checks.filter(check=>check.date<=today).map(check=>check.date).sort().at(-1)??null;
  return {completed:completed.length,partial:partial.length,eligible:eligible.length,
    recentCompleted:recent.filter(day=>dayStatus(day,checks)==='complete').length,
    recentTotal:recent.length,streak,last};
}
