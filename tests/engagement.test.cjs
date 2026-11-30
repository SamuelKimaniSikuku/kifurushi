const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {validBookingDates,formatBookingDate}=require('../lib/deliveryOffers.ts');
const {engagementCopy}=require('../lib/locales/engagement.ts');
test('optional booking dates are calendar dates, never a departure-date assumption',()=>{
 const today='2026-11-30';
 assert(validBookingDates('','',today));assert(validBookingDates('2026-12-01','',today));assert(validBookingDates('','2026-12-01',today));
 assert(validBookingDates('2026-12-01','2026-12-01',today));assert(validBookingDates(today,'2027-01-01',today));
 for(const [from,to] of [['2026-12-02','2026-12-01'],['2026-11-29',''],['','2026-11-29'],['2026-13-01',''],['2026-02-31',''],['Infinity','']])assert.equal(validBookingDates(from,to,today),false);
});
test('booking dates format without changing day or inventing unknown dates',()=>{
 assert.equal(formatBookingDate(null,'en-GB'),'');assert.equal(formatBookingDate('2026-12-01','en-GB'),'1 Dec 2026');
 assert.equal(formatBookingDate('invalid','en-GB'),'');
});
test('compact booking and WhatsApp prompt copy exists in every supported language',()=>{
 for(const lang of ['en','fr','sw'])for(const key of Object.keys(engagementCopy.en))assert.equal(typeof engagementCopy[lang][key],'string',`${lang}.${key}`);
});
