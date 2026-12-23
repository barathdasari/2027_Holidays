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
        ? ['home','calendar','planner','board','vault'].map(tab=>document.getElementById('view-'+tab)) : [],
    getElementById(id) {
        if (!elements.has(id)) elements.set(id, {
            addEventListener(){},classList:classes(), style:{}, value:''
        });
        return elements.get(id);
    }
};
const context = vm.createContext({
    assert, document, window:{addEventListener:(name,fn)=>fn()},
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
    localStorage.setItem(KEY,'broken');
    assert.equal(loadPlan().selected.length,0);
    assert(storageBlocked);
})()`,context).then(()=>console.log('All planner checks passed'));
