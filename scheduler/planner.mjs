// Local pure planning helper. No storage, network, patient data or automatic clinical clearance.
export function planVisits(input) {
  const DAY=86400000, dateRe=/^\d{4}-\d{2}-\d{2}$/;
  const parse=s=>{if(typeof s!=="string"||!dateRe.test(s))throw Error("Expected ISO calendar date");let n=Date.parse(s+"T00:00:00Z");if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==s)throw Error("Invalid calendar date: "+s);return n/DAY};
  const iso=n=>new Date(n*DAY).toISOString().slice(0,10);
  const add=(n,interval)=>{if(!interval||!Number.isInteger(interval.value)||interval.value<0)throw Error("Invalid interval");if(interval.unit==="days")return n+interval.value;if(!["months","years"].includes(interval.unit))throw Error("Unknown interval unit");let d=new Date(n*DAY),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+interval.value*(interval.unit==="years"?12:1));let last=new Date(d);last.setUTCMonth(last.getUTCMonth()+1,0);d.setUTCDate(Math.min(day,last.getUTCDate()));return d.getTime()/DAY};
  const sources=x=>Array.isArray(x)&&x.length>0&&x.every(s=>s&&typeof s.id==="string"&&s.id&&typeof s.version==="string"&&s.version&&typeof s.locator==="string"&&s.locator&&typeof s.url==="string"&&s.url);
  const reviewed=x=>x?.reviewed===true&&sources(x.sources);
  const key=(a,b)=>JSON.stringify([a,b].sort());
  const today=parse(input.today), horizon=parse(input.horizonEnd);
  if(horizon<today||horizon-today>366)throw Error("Horizon must be 0–366 days");
  if(!Array.isArray(input.doses)||input.doses.length>24)throw Error("Expected at most 24 dose events");
  const capacity=input.maxPerVisit;
  if(!Number.isInteger(capacity)||capacity<1||capacity>24)throw Error("Explicit pharmacist-approved visit capacity required");
  const slots=input.slots?Array.from(new Set(input.slots.map(parse))).filter(n=>n>=today&&n<=horizon).sort((a,b)=>a-b):Array.from({length:horizon-today+1},(_,i)=>today+i);
  const pairMap=new Map(), byId=new Map(), scheduled=new Map(), pending=new Map(), visits=new Map(), pairs=[], decisions=[];
  for(const d of input.doses){if(!d.id||typeof d.id!=="string"||byId.has(d.id))throw Error("Duplicate/missing event ID");byId.set(d.id,d);}
  for(const r of input.pairs??[]){if(r.a===r.b||!byId.has(r.a)||!byId.has(r.b))throw Error("Invalid pair event IDs");let k=key(r.a,r.b);if(pairMap.has(k))throw Error("Conflicting duplicate pair rule: "+k);pairMap.set(k,r);}
  function effectivePair(a,b){
    // Only explicit, reviewed, case/formulation-specific constraints are executable.
    const r=pairMap.get(key(a,b));
    if(!reviewed(r)||r.formulationsAndContextChecked!==true||!["allowed","not_preferred","not_allowed"].includes(r.sameDay)||!Number.isInteger(r.minimumDays)||r.minimumDays<0||!Number.isInteger(r.recommendedDays)||r.recommendedDays<0||
      (r.sameDay==="allowed"&&r.minimumDays!==0&&r.separateMinimumExplicit!==true)||
      (r.sameDay==="not_allowed"&&r.minimumDays===0)||
      (r.sameDay==="not_preferred"&&Math.max(r.minimumDays,r.recommendedDays)===0))return {a,b,sameDay:"unknown",reason:"Pair or separation not reviewed for actual formulations/context"};
    return {...r,a,b};
  }
  const ds=input.doses;
  for(let i=0;i<ds.length;i++)for(let j=i+1;j<ds.length;j++)pairs.push(effectivePair(ds[i].id,ds[j].id));
  function block(d,reason,details=[]){pending.set(d.id,{id:d.id,group:d.group,reason,details});}
  const eligible=[];
  for(const d of ds){
    // Coverage is informational, never substituted for clinical or legal eligibility.
    if(!reviewed(d)||!d.formulation||d.gates?.indication!=="yes"||d.gates?.legal!=="yes"||d.gates?.safety!=="yes"||d.gates?.historyChecked!=="yes"||d.gates?.timing!=="yes"||d.gates?.availability!=="yes"||d.gates?.priorInteractionsChecked!=="yes"){block(d,"eligibility_or_evidence_unverified");continue;}
    if(!d.window||!d.window.earliest||!d.window.latest){block(d,"missing_reviewed_date_window");continue;}
    let earliest=parse(d.window.earliest), latest=parse(d.window.latest), target=d.window.target?parse(d.window.target):earliest;
    if(earliest>latest||target<earliest||target>latest)throw Error("Inconsistent date window: "+d.id);
    // Prefer target/clinical window; never invent urgency from age or vaccine label.
    let priority=0;
    if(d.priority!==undefined){if(!Number.isInteger(d.priority)||d.priority<0||d.priority>10||!sources(d.prioritySources))throw Error("Priority must be 0–10 with evidence: "+d.id);priority=d.priority;}
    for(const dep of d.after??[]){if(dep.id===d.id||!byId.has(dep.id)||!reviewed(dep))throw Error("Invalid or unreviewed dependency: "+d.id);add(today,dep.minimum);if(dep.recommended)add(today,dep.recommended);if(dep.maximum)add(today,dep.maximum);}
    eligible.push({...d,earliest,latest,target,priority});
  }
  // Earlier deadlines, reviewed priority, earlier target, deterministic tie break.
  // Dependency graph is handled by scheduling only when predecessors have been placed.
  const compare=(a,b)=>a.latest-b.latest||b.priority-a.priority||a.target-b.target||(a.id<b.id?-1:a.id>b.id?1:0);
  const queue=eligible.sort(compare);
  while(queue.length){
    let idx=queue.findIndex(d=>(d.after??[]).every(dep=>scheduled.has(dep.id)||pending.has(dep.id)));
    if(idx<0){for(const d of queue)block(d,"cyclic_or_unresolved_dependencies");break;}
    const d=queue.splice(idx,1)[0];
    if((d.after??[]).some(dep=>pending.has(dep.id))){block(d,"predecessor_unresolved");continue;}
    let lo=Math.max(today,d.earliest,d.target),hi=Math.min(horizon,d.latest);
    const reasons=[];
    for(const dep of d.after??[]){const p=scheduled.get(dep.id),min=add(p.day,dep.minimum);lo=Math.max(lo,min);if(dep.recommended)lo=Math.max(lo,add(p.day,dep.recommended));if(dep.maximum)hi=Math.min(hi,add(p.day,dep.maximum));reasons.push({type:"dose_sequence",predecessor:dep.id,minimumDate:iso(min),recommendedDate:dep.recommended?iso(add(p.day,dep.recommended)):null,maximumDate:dep.maximum?iso(add(p.day,dep.maximum)):null,sources:dep.sources});}
    const unresolved=[];
    for(const p of scheduled.values()){
      const r=effectivePair(d.id,p.id);
      if(r.sameDay==="unknown")unresolved.push(p.id);
      else reasons.push({type:"pair",other:p.id,otherDate:iso(p.day),sameDay:r.sameDay,minimumDays:r.minimumDays,recommendedDays:r.recommendedDays,sources:r.sources});
    }
    if(unresolved.length){block(d,"pair_compatibility_or_interval_unknown",unresolved);continue;}
    // Do not presume that a pairwise check guarantees a group of 3+ is safe.
    function groupApproved(ids){
      if(ids.length<3)return true;
      return (input.groups??[]).some(g=>reviewed(g)&&g.formulationsAndContextChecked===true&&Array.isArray(g.ids)&&ids.every(id=>g.ids.includes(id)));
    }
    let chosen;
    for(const day of slots){
      if(day<lo||day>hi)continue;
      const existing=visits.get(day)??[];
      if(existing.length>=capacity||!groupApproved([...existing.map(x=>x.id),d.id]))continue;
      let ok=true;
      for(const p of scheduled.values()){
        const r=effectivePair(d.id,p.id),gap=Math.abs(day-p.day);
        if(gap===0){if(r.sameDay!=="allowed"||r.recommendedDays>0)ok=false;}
        else if(gap<Math.max(r.minimumDays,r.recommendedDays))ok=false;
        if(!ok)break;
      }
      if(ok){chosen=day;break;}
    }
    if(chosen===undefined){block(d,"no_supported_slot_in_reviewed_window",reasons);continue;}
    const item={id:d.id,group:d.group,formulation:d.formulation,day:chosen,date:iso(chosen),priority:d.priority,prioritySources:d.prioritySources??[],coverage:d.gates.coverage??"unknown",dateWindow:d.window,sources:d.sources,reasons,requiresRecheck:true};
    scheduled.set(d.id,item);if(!visits.has(chosen))visits.set(chosen,[]);visits.get(chosen).push(item);
  }
  for(const d of ds){let s=scheduled.get(d.id);decisions.push(s?{id:d.id,group:d.group,status:s.day===today?"proposed_today":"proposed_follow_up",date:s.date}: {id:d.id,group:d.group,status:"verify",reason:pending.get(d.id)?.reason??"unresolved"});}
  const resultVisits=[...visits.entries()].sort((a,b)=>a[0]-b[0]).map(([day,items])=>({date:iso(day),kind:day===today?"today":"follow_up",items:items.map(({day,...rest})=>rest),status:"proposed_not_booked"}));
  return {today:input.today,visits:resultVisits,decisions,verify:[...pending.values()],pairs,complete:pending.size===0,algorithm:"deterministic earliest-feasible greedy, not globally optimal",disclaimer:"Planning only; pharmacist must recheck all conditions and confirm before administration. Dates are not booked. No guarantee of clinical safety."};
}
