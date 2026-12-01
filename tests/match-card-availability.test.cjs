const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
    esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX,
  }});
  module._compile(outputText, filename);
};
let lang = 'en', lastOfferProps;
const responses=[];
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === '@/lib/db') return {respondMatch:async(...args)=>{responses.push(args);}};
  if (request === '@/components/DeliveryOffer') {
    const Actual=originalLoad.call(this,path.resolve(__dirname,'../components/DeliveryOffer.tsx'),parent,isMain).default;
    return {__esModule:true,default:props=>{lastOfferProps=props;return React.createElement(Actual,props);}};
  }
  if (request === '@/lib/i18n') return {
    useLang: () => ({ lang }),
    useT: () => require(`../lib/locales/${lang}.ts`)[lang],
  };
  if (request === '@/components/MatchSafety') return {
    __esModule: true, default: ({ children }) => children({ inspection: null, parcelDetails: null }),
  };
  if (request === '@/components/DeliveryProblem') return { __esModule: true, default: ({ children }) => children({ status: null, reportControl: null }) };
  if (request === 'next/link') return { __esModule: true, default: props => React.createElement('a', props) };
  if (request.startsWith('@/')) return originalLoad.call(this, path.resolve(__dirname, '..', request.slice(2)), parent, isMain);
  return originalLoad.call(this, request, parent, isMain);
};
const MatchCard = require('../components/MatchCard.tsx').default;
const { requestWeightCopy } = require('../lib/locales/requestWeight.ts');
// Keep locale hooks available during rendering. No effects or network calls run.
const base = { id: 'pending', tripId: 'trip', parcelId: 'parcel', requesterId: 'sender',
  status: 'requested', updatedAt: '2026-10-01T00:00:00Z', role: 'traveler',
  counterpartyId: 'sender', counterpartyName: 'Sender', route: 'Nairobi → Paris',
  hasCode: false, parcelWeightKg: 4, remainingKg: 10, tripSpaceKg: 10, requestAvailability: 'available' };
function render(overrides = {}) {
  return renderToStaticMarkup(React.createElement(MatchCard, {
    match: { ...base, ...overrides }, myUserId: 'traveler', onChanged: () => {}, defaultOpen: true,
  }));
}
const {helpCopy}=require('../lib/locales/help.ts');
function acceptButton(html) { return html.match(new RegExp(`<button[^>]*>${helpCopy[lang].accept}</button>`))?.[0]; }
test('booked request shows saved weight and explanation without false weight or waiting prompts', () => {
  lang = 'en';
  const html = render({ requestAvailability: 'booked_elsewhere' });
  assert.match(html, />4 kg</);
  assert.match(html, /Booked with another traveller/);
  assert.doesNotMatch(html, /Weight to agree|Agree the weight|waiting for you|Update parcel weight/);
  assert.equal(acceptButton(html), undefined);
  assert.match(html, /Write a message/);
  assert.match(html, />Decline</);
});
test('known and unknown weights allow acceptance; travellers can explicitly confirm extra capacity', () => {
  lang = 'en';
  assert.doesNotMatch(acceptButton(render()), /disabled/);
  const unknown = render({ parcelWeightKg: null });
  assert.match(unknown, /Weight to agree/);
  assert.doesNotMatch(acceptButton(unknown), /disabled/);
  assert.match(unknown, /You can accept now and agree the weight in Messages/);
  assert.doesNotMatch(acceptButton(render({ parcelWeightKg: null, remainingKg: 0 })), /disabled/);
  const oversized = render({ parcelWeightKg: 12 });
  assert.doesNotMatch(acceptButton(oversized), /disabled/);
  assert.match(oversized, /This parcel needs more space than is available/);
  assert.doesNotMatch(acceptButton(render({ remainingKg: 0 })), /disabled/);
  assert.match(acceptButton(render({remainingKg:0,role:'sender',requesterId:'other'})), /disabled/);
  assert.match(acceptButton(render({remainingKg:0,tripSpaceKg:null})), /disabled/);
  assert.match(acceptButton(render({remainingKg:0,tripSpaceKg:46})), /disabled/);
});
test('capacity separates pending requests from reservations and explains a full trip', () => {
  lang = 'en';
  const pending = render({parcelWeightKg:0.05,remainingKg:0});
  assert.match(pending, /50 g/);
  assert.match(pending, /Your trip capacity/);
  assert.match(pending, /Pending requests reserve no space/);
  assert.match(pending, /This trip is full/);
  assert.match(pending, /Edit capacity/);
  assert.match(pending, /dashboard\/listings\?kind=trip/);
  assert.doesNotMatch(acceptButton(pending), /disabled/);
  assert.match(pending, /Tap Accept request to confirm extra space/);
  assert.doesNotMatch(acceptButton(render({parcelWeightKg:0.05,tripSpaceKg:11,remainingKg:1})), /disabled/);
  const sender = render({role:'sender',requesterId:'traveler'});
  assert.doesNotMatch(sender, /Edit capacity|Your trip capacity/);
});
test('accepting unknown weight keeps a reminder in delivery details in every language', () => {
  for (lang of ['en', 'fr', 'sw']) {
    const pending = render({ parcelWeightKg: null });
    assert.doesNotMatch(acceptButton(pending), /disabled/);
    assert.ok(pending.includes(requestWeightCopy[lang].pending));
    for (const status of ['accepted', 'escrow_paid']) {
      const html = render({ status, parcelWeightKg: null });
      assert.ok(html.includes(requestWeightCopy[lang].acceptedUnknown));
      assert.doesNotMatch(html, /<p class="font-semibold">0 kg</);
    }
  }
  lang = 'en';
});
test('unknown weight never unlocks another booking, a closed listing, or the requester’s own acceptance', () => {
  for (const requestAvailability of ['booked_elsewhere', 'unavailable', 'unknown']) {
    assert.equal(acceptButton(render({ parcelWeightKg: null, requestAvailability })), undefined);
  }
  assert.equal(acceptButton(render({ parcelWeightKg: null, requesterId: 'traveler' })), undefined);
});
test('missing availability prompts refresh instead of claiming unknown weight', () => {
  lang = 'en';
  const html = render({ requestAvailability: 'unknown', parcelWeightKg: null });
  assert.match(html, /Could not check availability/);
  assert.doesNotMatch(html, /Weight to agree/);
  assert.equal(acceptButton(html), undefined);
});
test('closed request displays unavailable and hides irrelevant weight-edit link for sender', () => {
  lang = 'en';
  const html = render({ requestAvailability: 'unavailable', role: 'sender', requesterId: 'other' });
  assert.match(html, /Request no longer available/);
  assert.doesNotMatch(html, /Update parcel weight/);
  assert.equal(acceptButton(html), undefined);
});
test('all supported languages explain the hidden-listing case', () => {
  for (lang of ['en', 'fr', 'sw']) {
    const html = render({ requestAvailability: 'booked_elsewhere' });
    assert.ok(html.includes(requestWeightCopy[lang].bookedElsewhere));
    assert.ok(html.includes(requestWeightCopy[lang].bookedElsewhereHelp));
    assert.ok(!html.includes(requestWeightCopy[lang].pending));
    assert.equal(acceptButton(html), undefined);
  }
  lang = 'en';
});

test('inbox keeps messages open with one accept action above the conversation', () => {
  const html = renderToStaticMarkup(React.createElement(MatchCard, {
    match: base, myUserId: 'traveler', onChanged: () => {}, conversation: true,
  }));
  assert.match(html, /id="messages-panel-pending"[^>]*role="tabpanel"[^>]*class="conversation-messages/);
  assert.match(html, /id="details-panel-pending"[^>]*hidden=""/);
  assert.ok(html.indexOf('Accept request') < html.indexOf('id="messages-panel-pending"'));
  assert.equal((html.match(/>Accept request<\/button>/g)||[]).length, 1);
  assert.match(html, /More options/);
  assert.match(html, /Delivery details/);
});
test('cancelled conversations retain history without allowing a new message', () => {
  const html = renderToStaticMarkup(React.createElement(MatchCard, {
    match: {...base, status:'cancelled'}, myUserId:'traveler', onChanged:()=>{}, conversation:true,
  }));
  assert.match(html, /This request is closed/);
  assert.doesNotMatch(html, /Write a message/);
  assert.doesNotMatch(html, />Accept request</);
});

test('the main accept action uses the existing booking response and waits for explicit extra-capacity confirmation',async()=>{
 lang='en'; responses.length=0; render();
 assert.equal(lastOfferProps.action,'respond');assert.equal(lastOfferProps.acceptDisabled,false);
 await lastOfferProps.onAccept();assert.deepEqual(responses,[['pending',true]]);
 responses.length=0; render({parcelWeightKg:12});
 assert.equal(lastOfferProps.acceptDisabled,false);await lastOfferProps.onAccept();
 assert.equal(responses.length,0,'extra space must be confirmed before accepting');
});
