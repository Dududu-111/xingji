
global.window = global;
const fs = require('fs');
const vm = require('vm');
for (const f of ['assets/js/data.js','assets/js/engine.js']) {
  vm.runInThisContext(fs.readFileSync(f,'utf8'));
}
const E = window.XJ.ENGINE;
const picks = ['qingao','zongbing','guangji','paifang'];
const base = E.schedule(picks, {people:2, budget:450});
console.log('base days:', base.days.map(d=>d.id+':'+d.name+'['+d.rows.filter(r=>r.type==='spot').length+']').join(' | '));
console.log('base title:', base.title, '| per', base.per, '| stay', base.days.map(d=>d.stay).join(','));
const moved = E.schedule(picks, {people:2, budget:450, overrides:{guangji:{day:0}}});
console.log('moved days:', moved.days.map(d=>d.id+':'+d.name+'['+d.rows.filter(r=>r.type==='spot').length+']').join(' | '));
console.log('moved rows D1:', moved.days[0].rows.map(r=>r.type==='spot'?r.name:r.label).join(' -> '));
console.log('moved per:', moved.per, '| checks:', moved.checks.map(c=>c.id+':'+(c.ok?'ok':'bad')).join(','));
const three = E.schedule(picks, {people:2, budget:450, overrides:{guangji:{day:2}}});
console.log('3day title:', three.title, '| days', three.days.length, '| stays', three.days.map(d=>d.stay).join(','));

