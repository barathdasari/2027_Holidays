// Run with node planner.test.cjs. Exercise the actual inline script with DOM stubs.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const html = require('node:fs').readFileSync('index.html','utf8');
const script = html.split('<script>').pop().split('</script>')[0];
const data = new Map(), elements = new Map();
const classes = () => {
    const names = new Set();
    return {
        add(...args){ args.forEach(name=>names.add(name)); },
        remove(...args){ args.forEach(name=>names.delete(name)); },
        contains(name){ return names.has(name); },
        toggle(name,force){ if(force) names.add(name); else names.delete(name); }
    };
};
const document = {
    body:{classList:classes()},
    querySelectorAll: selector => selector === '.tab-view'
        ? ['home','calendar','planner','board','vault','optimise','finder','fund','journey','guide','transfer'].map(tab=>document.getElementById('view-'+tab)) : [],
    getElementById(id) {
        if (!elements.has(id)) elements.set(id, {
            addEventListener(){},classList:classes(), style:{}, value:''
        });
        return elements.get(id);
    }
};
const context = vm.createContext({
    assert, Buffer, document, window:{addEventListener:(name,fn)=>fn()},
    localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},
    confirm:()=>true, alert(){}, location:{reload(){}}, setTimeout(){}, clearTimeout(){}
});
vm.runInContext(script,context);
vm.runInContext(`(async () => {
    assert.equal(byId('strip').innerHTML.match(/jumpMonth/g).length,12);
    assert.equal(byId('picks').innerHTML.match(/openModal/g).length,3);
    assert.equal(byId('spend').textContent,'₹0');
    jumpMonth(1);
    assert.equal(byId('calendar-grid').innerHTML.match(/handleCalendarDayClick/g).length,28);
    assert(byId('view-home').classList.contains('hidden'));
    assert(!byId('view-calendar').classList.contains('hidden'));
    setMonth(-1);
    assert.equal(byId('calendar-grid').innerHTML.match(/handleCalendarDayClick/g).length,365);
    switchTab('home');
    toggleTheme();
    assert(document.body.classList.contains('night'));
    toggleTheme();
    toggleTrip('jan-ny');
    assert.equal(byId('travel-summary').textContent,'3 travel days');
    assert.equal(byId('spend').textContent,'₹8,500');
    assert(byId('strip').innerHTML.includes('trip planned'));
    assert.equal(computeSelectedWindowsDaysOff(),3);
    toggleTrip('may-bakrid');
    toggleTrip('may-bakrid-fl');
    assert.equal(state.selected.length,2);
    assert.equal(state.flDates.length,0);
    toggleTrip('may-bakrid');
    handleCalendarDayClick('2027-05-18');
    toggleTrip('may-bakrid-fl');
    assert.equal(state.ptoDates.length,3);
    assert.equal(state.flDates.length,1);
    assert.equal(computeSelectedWindowsDaysOff(),12);
    state = loadPlan();
    toggleTrip('may-bakrid-fl');
    assert.deepEqual(state.ptoDates,['2027-05-18']);
    for(const date of ['03-22','05-20','06-16']) handleCalendarDayClick('2027-'+date);
    assert.equal(state.flDates.length,2);
    const payload = encodeURIComponent(JSON.stringify({...DYNAMIC_DESTINATIONS.short.winter[0],
        startDate:'2027-01-01',endDate:'2027-01-03'}));
    addCustomTripFromDrawer(payload);
    assert.equal(state.customTrips.length,0);
    toggleTrip('jan-ny');
    addCustomTripFromDrawer(payload);
    assert.equal(state.customTrips.length,1);
    assert.equal(state.customTrips[0].daysOff,3);
    const backup = JSON.stringify(state);
    resetAllSelections();
    const restore = text => restorePlan({files:[{text:async()=>text}]});
    await restore(backup);
    assert.deepEqual(loadPlan(),JSON.parse(backup));
    await restore('{}');
    assert.deepEqual(loadPlan(),JSON.parse(backup));
    assert.throws(()=>validate({...state,manual:['2027-02-30']}));
    assert.throws(()=>validate({...state,ptoAllowance:-1}));
    state = validate({selected:['may-bakrid-fl'],customTrips:[],ptoDates:['2027-05-18'],
        flDates:[],ptoAllowance:18,custom:{}},true);
    toggleTrip('may-bakrid-fl');
    assert.deepEqual(state.ptoDates,['2027-05-18']);
    state.ptoAllowance=1;
    handleCalendarDayClick('2027-05-19');
    assert.equal(state.ptoDates.length,1);
    const original=state;
    state=validate({version:3,selected:[],customTrips:[],manual:[],custom:{},ptoAllowance:18});
    const config={pto:15,fl:2,min:3,max:10,gap:14,from:'2027-01-01',until:'2027-12-31'};
    const windows=bridgeCandidates(state,config);
    assert(windows.some(w=>yearDates[w.start]==='2027-05-15' && w.days===9 && w.p===3 && w.f===1));
    assert(windows.some(w=>w.start===0 && w.days===3 && !w.p && !w.f));
    const sample=windows.filter(w=>w.start<10).slice(0,12);
    assert(sample.length>3);
    for(let mode=0;mode<3;mode++){
        const policy={pto:4,fl:1,gap:1};
        const value=plan=>plan.reduce((sum,w)=>sum+(mode===0?w.days*100-w.p-w.f:
            mode===1?100000-(w.p+w.f)*400+w.days:
            (w.days>=7?401:1)*w.days*100-w.p-w.f),0);
        let highest=0;
        for(let mask=0;mask<2**sample.length;mask++){
            const subset=sample.filter((_,i)=>mask&(1<<i));
            if(subset.some((w,i)=>i && w.start<=subset[i-1].end+policy.gap)) continue;
            if(subset.reduce((a,w)=>a+w.p,0)>4 || subset.reduce((a,w)=>a+w.f,0)>1) continue;
            highest=Math.max(highest,value(subset));
        }
        assert.equal(value(bestBreaks(sample,policy,mode)),highest);
        const result=bestBreaks(windows,config,mode);
        assert(result.every((w,i)=>!i || w.start>result[i-1].end+config.gap));
        assert(result.reduce((a,w)=>a+w.p,0)<=15);
        assert(result.reduce((a,w)=>a+w.f,0)<=2);
        assert.equal(new Set(bridgeDates(result)).size,bridgeDates(result).length);
    }
    byId('from-date').value=config.from;
    byId('until-date').value=config.until;
    for(const [name,n] of Object.entries({min:3,max:10,gap:14,reserve:3,floating:2}))
        Object.assign(byId('opt-'+name),{value:String(n),min:'0',max:'120'});
    state.manual=['2027-05-18'];
    state.selected=['jan-ny'];
    recalculate(state);
    const baselineDays=computeSelectedWindowsDaysOff();
    assert.equal(baselineDays,7);
    switchTab('optimise');
    assert.equal(scenarios.length,3);
    applyScenario(0);
    assert(state.bridge.length && !state.bridge.includes('2027-05-18') && !state.bridge.includes('2027-01-01'));
    assert.equal(computeSelectedWindowsDaysOff(),baselineDays+state.bridge.length);
    assert.deepEqual(loadPlan().bridge,state.bridge);
    applyScenario(2);
    assert.deepEqual(state.bridge,bridgeDates(scenarios[2]));
    applyScenario(-1);
    assert.deepEqual(state.ptoDates,['2027-05-18']);
    assert.deepEqual(state.selected,['jan-ny']);
    byId('opt-reserve').value='18';
    comparePlans();
    assert.equal(scenarios.length,0);
    byId('opt-reserve').value='17';
    byId('opt-floating').value='0';
    comparePlans();
    assert(scenarios[0].length && scenarios[0].every(w=>w.p+w.f===0));
    assert.equal(places.length,110);
    assert.equal(new Set(places.map(x=>x.destination)).size,110);
    const january=yearDates.slice(0,3);
    for(const p of places) {
        assert(p.url.startsWith('https://') && p.season.length && routeLabels[p.mode]);
        const rank=evaluatePlace(p,january,40000,'Any');
        assert(rank.score>=0 && rank.score<=100 && rank.budget>0 && rank.usable>=0);
    }
    const hampi=places.find(p=>p.destination==='Hampi');
    assert.equal(evaluatePlace(hampi,january,40000,'Any').budget,20000);
    assert.equal(evaluatePlace(hampi,january,40000,'Any').usable,2);
    assert(evaluatePlace(hampi,january,40000,'Heritage').score>evaluatePlace(hampi,yearDates.slice(120,123),40000,'Heritage').score);
    state=validate({version:3,selected:[],customTrips:[],manual:[],custom:{},ptoAllowance:18});
    byId('pair-budget').value='40000';
    byId('interest').value='Any';
    byId('scope').value='all';
    openFinder('2027-05-15','2027-05-23');
    assert.equal(results.length,110);
    assert(byId('finder-info').textContent.includes('3 PTO + 1 FL'));
    for(let i=0;i<5;i++) comparePlace(i);
    assert.equal(shortlist.length,4);
    byId('scope').value='abroad';
    renderFinder();
    assert(byId('matches').innerHTML.includes('19 destinations'));
    byId('scope').value='all';
    byId('place-query').value='Hampi';
    renderFinder();
    assert(byId('matches').innerHTML.includes('Hampi'));
    state.bridge=yearDates.filter(d=>d>='2027-05-15' && d<='2027-05-23');
    recalculate(state);
    renderFinder();
    assert(byId('finder-info').textContent.includes('0 PTO + 0 FL'));
    choosePlace(hampi.id);
    assert.equal(state.ptoDates.length,3);
    assert.equal(state.flDates.length,1);
    assert.equal(loadPlan().customTrips[0].destination,'Hampi');
    openFinder('2027-05-15','2027-05-23');
    assert(tripRange.block);
    choosePlace(hampi.id);
    assert.equal(state.customTrips.length,1);
    applyScenario(-1);
    assert.equal(state.ptoDates.length,3);
    byId('return-date').value='2027-02-30';
    renderFinder();
    assert.equal(tripRange,null);
    const profile={limit:100000,monthly:10000,opening:0,unit:10000,enabled:true};
    const future=[{id:'feb',date:'2027-02-15',cost:18000}];
    assert.equal(availableBreaks(profile,future)[0],0);
    assert.equal(availableBreaks(profile,future)[2],1);
    const gapModel=project(profile,[...future,{id:'jan',date:'2027-01-02',cost:12000}]);
    assert.equal(gapModel.need,15000);
    assert.equal(gapModel.low,-10000);
    assert.equal(gapModel.departures.jan,-2000);
    assert.equal(gapModel.flows[11].balance,90000);
    assert.equal(gapModel.left,70000);
    const cheap=evaluatePlace(hampi,january,40000,'Any','Economy');
    assert.equal(cheap.budget,17000);
    assert.equal(evaluatePlace(hampi,january,40000,'Any','Premium').budget,27200);
    const activeTrip=state.customTrips[0];
    const oldCost=ledgerFor(activeTrip).forecast;
    const costs=getTripCustom(activeTrip);
    costs.actual=[0,5000,null,null,null,null];
    assert.equal(ledgerFor(activeTrip).spent,5000);
    assert.equal(ledgerFor(activeTrip).forecast,oldCost-costs.estimate[0]-costs.estimate[1]+5000);
    state.fund=profile;
    saveState();
    assert.deepEqual(loadPlan().custom[activeTrip.id].actual,costs.actual);
    assert.deepEqual(loadPlan().fund,profile);
    assert.throws(()=>validate({...state,fund:{...profile,unit:0}}));
    assert.throws(()=>validate({...state,custom:{[activeTrip.id]:{...costs,actual:[-1]}}}));
    switchTab('fund');
    assert.equal(byId('cashflow').innerHTML.match(/<tr>/g).length,12);
    for(const mode of [0,1,2]){
        const policy={...config,capacity:availableBreaks(profile,future)};
        const selection=bestBreaks(windows,policy,mode);
        assert(selection.length>0);
        const projection=project(profile,[...future,...selection.map(w=>({date:yearDates[w.start],cost:profile.unit}))]);
        assert(projection.left>=0 && projection.low>=0);
        assert.equal(bestBreaks(windows,{...config,capacity:Array(12).fill(0)},mode).length,0);
        const single=bestBreaks(windows,{...config,capacity:Array(12).fill(1)},mode);
        assert.equal(single.length,1);
        assert.equal(single[0].days,mode===1?3:10);
    }
    state=validate({version:3,selected:[],customTrips:[],manual:[],custom:{},ptoAllowance:18});
    state.fund.enabled=true;
    byId('opt-reserve').value='3';
    byId('opt-floating').value='2';
    switchTab('optimise');
    assert.equal(scenarios.length,3);
    assert(scenarios.every(plan=>plan.length<=10));
    assert(byId('comparisons').innerHTML.includes('Funded by departure'));
    state=validate({version:3,selected:['may-bakrid-fl'],customTrips:[],manual:['2027-05-18'],ptoAllowance:18,custom:{}});
    const trip=findTripById('may-bakrid-fl');
    const details={...journal(trip),status:'Booked',leave:'Approved',days:['<img src=x>','Walk'],
        bookings:[{kind:'Hotel',name:'Lake & Hill',ref:'PRIVATE-123',date:'2027-05-15',time:'14:00',deadline:'2027-05-01'}]};
    assert.equal(setJournal(trip,details),'');
    assert.equal(countdown(trip,'2027-05-14'),'1 day to go');
    assert.equal(countdown(trip,'2027-05-15'),'Starts today');
    getTripCustom(trip).destination='Bali, Indonesia; '+ 'ర'.repeat(45);
    const cal=calendarFile([trip]);
    assert(cal.includes('DTEND;VALUE=DATE:20270524'));
    assert(cal.includes('DTSTART;VALUE=DATE:20270501'));
    assert(!cal.includes('PRIVATE-123'));
    assert(cal.split(String.fromCharCode(13,10)).every(line=>Buffer.byteLength(line)<=75));
    assert(!tripSheet(trip,false).includes('PRIVATE-123'));
    assert(tripSheet(trip,true).includes('PRIVATE-123'));
    assert(tripSheet(trip,true).includes('&lt;img'));
    assert(suggestedKit(trip).includes('Travel insurance'));
    saveState();
    assert.deepEqual(loadPlan().custom[trip.id].journal,details);
    assert(!validJournal({...details,bookings:[{...details.bookings[0],deadline:'2027-02-30'}]}));
    setJournal(trip,{...details,status:'Cancelled'});
    assert.equal(planned(state).length,0);
    getTripCustom(trip).actual=[500,null,null,null,null,null];
    assert.equal(commitments()[0].cost,500);
    assert.deepEqual(state.ptoDates,['2027-05-18']);
    assert(!calendarFile([trip]).includes('BEGIN:VEVENT'));
    toggleTrip('may-bakrid');
    assert(setJournal(trip,details).length>0);
    assert.equal(journal(trip).status,'Cancelled');
    toggleTrip('may-bakrid');
    assert.equal(setJournal(trip,details),'');
    assert.equal(state.ptoDates.length,3);
    const past=manualTrip('journal-100','Singapore','2026-10-23','2026-10-28');
    state.journeys.push(past);
    setJournal(past,{...journal(past),status:'Completed',rating:5});
    assert.equal(planned(state).length,1);
    saveState();
    assert.equal(loadPlan().journeys[0].daysOff,6);
    assert.equal(loadPlan().custom[past.id].journal.rating,5);
    manageTrip(past.id);
    assert(byId('journey-form').innerHTML.includes('Day 6'));
    renderTripBoard();
    assert(byId('history-count').textContent.includes('5.0/5'));
    for(const p of places){
        assert(Number.isFinite(p.lat)&&Math.abs(p.lat)<90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<180);
        assert(p.currency==='INR'||currencies.includes(p.currency));
        assert(mapUrl(p).includes('marker='+p.lat+','+p.lon));
        const links=searchLinks(p,'2027-01-01','2027-01-03');
        assert(links.includes('2027-01-03')&&links.includes('api=1'));
        for(const len of [1,2,3,5,9,30]){
            const itinerary=draftDays(p,yearDates.slice(0,len));
            assert.equal(itinerary.length,len);
            assert(itinerary.every(day=>day&&!day.includes('undefined')));
        }
    }
    const sg=places.find(p=>p.destination==='Singapore');
    assert.equal(sg.currency,'SGD');
    openGuide(sg.id,'2027-01-01','2027-01-03');
    assert(byId('guide-draft').innerHTML.includes('Marina Bay'));
    assert(byId('guide-links').innerHTML.includes('booking.com'));
    assert(byId('guide-prep').innerHTML.includes('passport'));
    loadMap();
    assert(byId('guide-map').innerHTML.includes('openstreetmap.org'));
    byId('draft-place').value=String(sg.id);
    byId('day-0').value='My own route';
    byId('day-1').value='';
    fillDraft(past.id);
    assert.equal(byId('day-0').value,'My own route');
    assert(byId('day-1').value.includes('Marina Bay'));
    const dr=dailyRows({time:['2025-01-01','2025-01-02','2025-02-02'],temperature_2m_min:[16,18,null],temperature_2m_max:[25,29,30],precipitation_sum:[0,5,1]},true);
    assert.equal(dr.length,2);
    assert.deepEqual(climateRows(dr,['2027-01-12']),[{label:'January',lo:17,hi:27,rain:50}]);
    const sampleRates=[{base:'INR',quote:'SGD',rate:0.02,date:'2026-12-22'}];
    assert(convertQuote(sampleRates,'SGD',100,false).startsWith('SGD 2 '));
    assert(convertQuote(sampleRates,'SGD',2,true).startsWith('INR 100 '));
    assert.throws(()=>convertQuote(sampleRates,'USD',1,false));
    let writes=0;
    const mockFile={name:'test.json',getFile:async()=>({text:async()=>'old'}),createWritable:async()=>({write:async()=>writes++,close:async()=>{}})};
    await assert.rejects(writeLinked(mockFile,'changed'),/File changed/);
    assert.equal(writes,0);
    await writeLinked(mockFile,'old');
    assert.equal(writes,1);
    state=original;
    localStorage.setItem(KEY,'broken');
    assert.equal(loadPlan().selected.length,0);
    assert(storageBlocked);
})()`,context).then(()=>console.log('All planner checks passed'));
