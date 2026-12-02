const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX,
}}).outputText, f);

let uid = 'traveller', failure = false, calls = [], lang = 'en';
let rows = [{ id: 'existing-match', trip_id: 'trip', parcel_id: 'parcel', requester_id: 'traveller', status: 'requested', updated_at: '2026-12-01T10:00:00Z' }];
const client = {
  auth: { getSession: async () => ({ data: { session: uid ? { user: { id: uid } } : null } }) },
  from(table) {
    calls.push(table);
    return { select(columns) { calls.push(columns); return { order: async () => failure ? { error: new Error('Read failed') } : { data: rows } }; } };
  },
};
const realLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === './supabase' && parent?.filename.endsWith('/lib/db.ts')) return { supabase: client };
  if (request === '@/lib/i18n') return { useLang: () => ({ lang }), useT: () => ({
    experience: { totalBudget: 'Total budget', neededBy: 'Needed by', unverified: 'ID not verified', available: kg => `${kg} kg available`, newTraveller: 'New traveller', departs: 'Departs' },
    browse: { shareText: () => '', offerToCarry: 'Offer to carry this', yourParcel: 'Your parcel', edit: 'Edit', offerSent: 'Offer sent', requestTraveller: 'Request this traveller', yourTrip: 'Your trip', requestSent: 'Request sent' },
  }) };
  if (request === '@/components/ShareListing') return { __esModule: true, default: () => React.createElement('button', null, 'Share') };
  if (request === 'next/link') return { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) };
  if (request.startsWith('@/')) request = path.join(__dirname, '..', request.slice(2));
  return realLoad.call(this, request, parent, isMain);
};
const { fetchMyListingRequests } = require('../lib/db.ts');
const { parcelRequestFor, tripRequestFor } = require('../lib/listingRequests.ts');
const ParcelCard = require('../components/ParcelCard.tsx').default;
const TripCard = require('../components/TripCard.tsx').default;
const TravellerSuggestions = require('../components/TravellerSuggestions.tsx').default;
Module._load = realLoad;

const parcel = { id: 'parcel', senderId: 'sender', senderName: 'June', senderVerified: false, senderRating: null, description: 'Birth certificate', fromCountry: 'KE', fromCity: 'Nairobi', toCountry: 'FR', toCity: 'Paris', neededBy: '2027-01-18', weightKg: null, categories: ['certificates'], budgetUsd: 20 };
const render = (request, props = {}) => renderToStaticMarkup(React.createElement(ParcelCard, { parcel, request, viewerId: 'traveller', onOffer: () => {}, ...props }));
const trip = { id: 'trip', travelerId: 'traveller', travelerName: 'Charity', travelerVerified: false, travelerRating: null, tripsCompleted: 0, fromCountry: 'KE', fromCity: 'Nairobi', toCountry: 'FR', toCity: 'Paris', departDate: '2027-01-18', pricePerKg: 10, spaceKg: 10, remainingKg: 10, categoriesAccepted: ['certificates'], notes: '' };
const renderTrip = (request, props = {}) => renderToStaticMarkup(React.createElement(TripCard, { trip, request, viewerId: 'sender', onRequest: () => {}, ...props }));

test('returning to a listing reloads the saved request and renders its exact conversation', async () => {
  const first = await fetchMyListingRequests('traveller');
  const afterReturn = await fetchMyListingRequests('traveller');
  assert.deepEqual(afterReturn, first);
  const html = render(parcelRequestFor(afterReturn, 'parcel'));
  assert.match(html, /Request sent/);
  assert.match(html, /View conversation/);
  assert.match(html, /href="\/dashboard#messages-existing-match"/);
  assert.doesNotMatch(html, /Offer to carry this/);
  assert.deepEqual([...new Set(calls)], ['matches', 'id, trip_id, parcel_id, requester_id, status, updated_at']);
});

test('incoming, accepted and closed requests are not described as an outgoing pending offer', () => {
  const base = { id: 'match', tripId: 'trip', parcelId: 'parcel', requesterId: 'sender', updatedAt: '2026-12-01', status: 'requested' };
  assert.match(render(base), /Request received/);
  for (const [status, text] of [['accepted', 'Accepted'], ['declined', 'Request declined'], ['cancelled', 'Request cancelled'], ['released', 'Completed']]) {
    const html = render({ ...base, status });
    assert.ok(html.includes(text));
    assert.doesNotMatch(html, /Request sent|Offer to carry this/);
  }
});

test('current request wins over older or newer closed conversations; trip and parcel scope stay exact', () => {
  const base = { id: 'active', tripId: 'trip-a', parcelId: 'parcel', requesterId: 'traveller', updatedAt: '2026-12-01', status: 'requested' };
  const closed = { ...base, id: 'closed', tripId: 'trip-b', status: 'cancelled', updatedAt: '2026-12-02' };
  const requests = [closed, base, { ...base, id: 'other', parcelId: 'other-parcel', updatedAt: '2026-12-03' }];
  assert.equal(parcelRequestFor(requests, 'parcel').id, 'active');
  assert.equal(parcelRequestFor(requests, 'parcel', 'trip-b').id, 'closed');
  assert.equal(parcelRequestFor(requests, 'missing'), undefined);
  assert.equal(requests[0].id, 'closed');
});

test('failed reads and account changes cannot be interpreted as no previous request', async () => {
  failure = true;
  await assert.rejects(fetchMyListingRequests('traveller'), /Read failed/);
  failure = false; calls = []; uid = 'another-user';
  await assert.rejects(fetchMyListingRequests('traveller'), /Session changed/);
  uid = null;
  await assert.rejects(fetchMyListingRequests('traveller'), /Session changed/);
  assert.deepEqual(calls, []);
  uid = 'traveller';
});

test('unknown request status disables offering; ordinary cards remain available and translations stay concise', () => {
  assert.match(render(undefined), /Offer to carry this/);
  const loading = render(undefined, { checkingRequest: true });
  assert.match(loading, /Checking request/);
  assert.match(loading, /disabled=""/);
  const request = { id: 'match', status: 'requested', requesterId: 'traveller' };
  lang = 'fr'; assert.match(render(request), /Demande envoyée/);
  lang = 'sw'; assert.match(render(request), /Ombi limetumwa/);
  lang = 'en';
});

test('a sender returning to a traveller gets the saved request and exact chat link', async () => {
  uid = 'sender';
  rows = [{ id: 'sender-match', trip_id: 'trip', parcel_id: 'parcel', requester_id: 'sender', status: 'requested', updated_at: '2026-12-02T10:00:00Z' }];
  const saved = await fetchMyListingRequests('sender');
  const returned = await fetchMyListingRequests('sender');
  assert.deepEqual(returned, saved);
  const html = renderTrip(tripRequestFor(returned, 'trip'));
  assert.match(html, /Request sent/);
  assert.match(html, /View conversation/);
  assert.match(html, /href="\/dashboard#messages-sender-match"/);
  assert.doesNotMatch(html, /Request this traveller/);
});

test('each traveller trip and selected parcel retain their own conversation', () => {
  const first = { id: 'first', tripId: 'trip', parcelId: 'parcel', requesterId: 'sender', status: 'requested', updatedAt: '2026-12-01' };
  const otherParcel = { ...first, id: 'other-parcel-match', parcelId: 'second-parcel', updatedAt: '2026-12-02' };
  const closed = { ...first, id: 'closed', status: 'cancelled', updatedAt: '2026-12-03' };
  const anotherTrip = { ...first, id: 'another-date', tripId: 'different-trip', updatedAt: '2026-12-04' };
  const requests = [closed, first, otherParcel, anotherTrip];
  assert.equal(tripRequestFor(requests, 'trip').id, 'other-parcel-match');
  assert.equal(tripRequestFor(requests, 'trip', 'parcel').id, 'first');
  assert.equal(tripRequestFor(requests, 'trip', 'unrequested-parcel'), undefined);
  assert.equal(tripRequestFor(requests, 'unrequested-trip'), undefined);
  assert.equal(requests[0].id, 'closed');
});

test('traveller cards show received, accepted and closed statuses without a second request action', () => {
  for (const [status, text] of [['requested', 'Request received'], ['accepted', 'Accepted'], ['declined', 'Request declined'], ['cancelled', 'Request cancelled'], ['released', 'Completed']]) {
    const html = renderTrip({ id: 'match', requesterId: 'traveller', status });
    assert.ok(html.includes(text));
    assert.doesNotMatch(html, /Request sent|Request this traveller/);
  }
});

test('homepage cards use the saved chat while unrequested and owned trips keep their normal actions', () => {
  const request = { id: 'saved', requesterId: 'sender', status: 'requested' };
  const html = renderTrip(request, { onRequest: undefined, detailsHref: '/trips?open=trip' });
  assert.match(html, /Request sent/);
  assert.match(html, /dashboard#messages-saved/);
  assert.doesNotMatch(html, /View trip/);
  assert.match(renderTrip(undefined, { onRequest: undefined, detailsHref: '/trips?open=trip' }), /View trip/);
  assert.match(renderTrip(undefined), /Request this traveller/);
  assert.match(renderTrip(undefined, { checkingRequest: true }), /disabled=""/);
  const owned = renderTrip(request, { mine: true });
  assert.match(owned, /Your trip/);
  assert.doesNotMatch(owned, /View conversation|Request this traveller/);
});

test('suggested travellers link to the request for the selected parcel, not a different parcel', () => {
  const renderSuggestions = requests => renderToStaticMarkup(React.createElement(TravellerSuggestions, { parcel, trips: [trip], busy: false, requests, viewerId: 'sender', onRequest: () => {} }));
  const request = { id: 'suggestion-match', tripId: 'trip', parcelId: 'parcel', requesterId: 'sender', status: 'requested', updatedAt: '2026-12-02' };
  assert.match(renderSuggestions([request]), /Request sent/);
  assert.match(renderSuggestions([request]), /dashboard#messages-suggestion-match/);
  assert.doesNotMatch(renderSuggestions([{ ...request, parcelId: 'another-parcel' }]), /Request sent|dashboard#messages-suggestion-match/);
});

test('traveller request links support French and Swahili', () => {
  const request = { id: 'saved', requesterId: 'sender', status: 'requested' };
  lang = 'fr'; assert.match(renderTrip(request), /Demande envoyée/);
  lang = 'sw'; assert.match(renderTrip(request), /Ombi limetumwa/);
  lang = 'en';
});
