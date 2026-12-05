import { planVisits } from './planner.mjs';
function runTests(planVisits){
  const ev=[{id:"synthetic",version:"fixture",locator:"test",url:"https://example.invalid/fictional"}];
  const mk=(id,priority=0,window={earliest:"2026-12-05",latest:"2026-12-30"})=>({id,group:id,formulation:"fictional-"+id,reviewed:true,sources:ev,priority,prioritySources:ev,window,gates:{indication:"yes",legal:"yes",safety:"yes",historyChecked:"yes",timing:"yes",availability:"yes",priorInteractionsChecked:"yes",coverage:"unknown"}});
  const pair=(a,b,sameDay="allowed",minimumDays=0,recommendedDays=0)=>({a,b,sameDay,minimumDays,recommendedDays,reviewed:true,formulationsAndContextChecked:true,sources:ev});
  const ids=["A","B","C","D","E"], doses=ids.map((x,i)=>mk(x,5-i)), pairs=[];
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)pairs.push(pair(ids[i],ids[j]));
  const idx=pairs.findIndex(p=>p.a==="A"&&p.b==="E");pairs[idx]=pair("A","E","not_preferred",0,14);
  const base={today:"2026-12-05",horizonEnd:"2026-12-30",maxPerVisit:4,doses,pairs,groups:[{ids:["A","B","C","D"],reviewed:true,formulationsAndContextChecked:true,sources:ev}]};
  const assert=(c,m)=>{if(!c)throw Error(m);};let n=0;
  let r=planVisits(base);assert(r.visits.length===2&&r.visits[0].items.length===4&&r.visits[1].date==="2026-12-19"&&r.complete,"five-dose grouping/14-day separation");n++;
  r=planVisits({...base,pairs:pairs.filter(p=>!(p.a==="A"&&p.b==="E"))});assert(r.verify.some(x=>x.id==="E"&&x.reason==="pair_compatibility_or_interval_unknown"),"unknown blocks");n++;
  r=planVisits({...base,doses:doses.map(x=>x.id==="E"?{...x,gates:{...x.gates,safety:"unknown"}}:x)});assert(r.verify.some(x=>x.id==="E"),"safety gate");n++;
  r=planVisits({...base,groups:[]});assert(r.visits.every(v=>v.items.length<=2),"no implicit higher-order compatibility");n++;
  r=planVisits({...base,maxPerVisit:1});assert(r.visits.every(v=>v.items.length===1),"capacity");n++;
  r=planVisits({...base,pairs:pairs.map(p=>p.a==="A"&&p.b==="E"?pair("A","E","not_allowed",14,0):p)});assert(r.decisions.find(d=>d.id==="E").date==="2026-12-19","hard separation");n++;
  r=planVisits({...base,doses:[mk("A",1),{...mk("B",0,{earliest:"2026-12-05",latest:"2027-03-05"}),after:[{id:"A",minimum:{value:2,unit:"months"},reviewed:true,sources:ev}]}],pairs:[pair("A","B","not_allowed",1)],horizonEnd:"2027-03-05"});assert(r.decisions.find(d=>d.id==="B").date==="2027-02-05","calendar month dependency");n++;
  r=planVisits({...base,doses:[mk("A",1),mk("E",0,{earliest:"2026-12-05",latest:"2026-12-10"})],pairs:[pair("A","E","not_allowed",14)]});assert(r.decisions.find(d=>d.id==="E").date==="2026-12-05"&&r.decisions.find(d=>d.id==="A").date==="2026-12-19","deadline priority");n++;
  r=planVisits({...base,doses:[mk("A"),mk("E")],pairs:[pair("A","E","not_allowed",0)]});assert(r.verify.length===1,"undefined mandatory separation blocks");n++;
  r=planVisits({...base,doses:[mk("A"),mk("E")],pairs:[pair("A","E","allowed",0,0)],slots:["2026-12-10"]});assert(r.visits[0].date==="2026-12-10","slot availability");n++;
  return {passed:n,syntheticExample:planVisits(base).visits.map(v=>({date:v.date,ids:v.items.map(i=>i.id)}))};
}
console.log(JSON.stringify(runTests(planVisits),null,2));
