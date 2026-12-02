"use client";
import { useState } from 'react';
import { useLang } from '@/lib/i18n';
import { publicCopy } from '@/lib/locales/publicPages';
import { storyDraft } from '@/lib/stories';
import CustomerTestimonial from '@/components/CustomerTestimonial';

export default function StoriesPage() {
 const {lang}=useLang(),s=publicCopy[lang];
 const [name,setName]=useState(''),[role,setRole]=useState('sender'),[route,setRoute]=useState(''),[story,setStory]=useState(''),[consent,setConsent]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 function draft(){const value=storyDraft({name,role,route,story,consent},lang);setError(value?'':s.invalid);setNotice('');return value;}
 return <div className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
  <h1 className="text-3xl font-bold text-forest">{s.stories}</h1><p className="mt-3 text-lg text-muted">{s.storiesIntro}</p>
  <div className="mt-6"><CustomerTestimonial /></div>
  <form className="card mt-6 space-y-5 p-5 sm:p-7" onSubmit={event=>{event.preventDefault();const value=draft();if(value){setNotice(s.draftReady);window.location.href=value.href;}}}>
   <div className="grid gap-5 sm:grid-cols-2"><label className="field-label">{s.name}<input className="field mt-2" autoComplete="given-name" maxLength={50} value={name} onChange={event=>setName(event.target.value)}/></label>
   <label className="field-label">{s.role}<select className="field mt-2" value={role} onChange={event=>setRole(event.target.value)}><option value="sender">{s.sender}</option><option value="traveller">{s.traveller}</option></select></label></div>
   <div><label className="field-label" htmlFor="story-route">{s.route}</label><input id="story-route" className="field" required minLength={3} maxLength={100} value={route} onChange={event=>setRoute(event.target.value)} aria-describedby="route-help"/><p id="route-help" className="mt-1 text-sm text-muted">{s.routeHint}</p></div>
   <div><label className="field-label" htmlFor="story-text">{s.experience}</label><textarea id="story-text" className="field min-h-36" required minLength={20} maxLength={1200} rows={5} value={story} onChange={event=>setStory(event.target.value)} aria-describedby="story-help story-privacy"/><p id="story-help" className="mt-1 text-sm text-muted">{s.experienceHint}</p><p id="story-privacy" className="mt-2 text-sm text-muted">{s.privacy}</p></div>
   <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed"><input type="checkbox" required checked={consent} onChange={event=>setConsent(event.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-forest"/>{s.consent}</label>
   <p className="text-sm text-muted">{s.reviewNote}</p>
   {error&&<p role="alert" className="field-error">{error}</p>}
   <button className="btn-primary w-full" type="submit">{s.openDraft}</button><p className="text-sm text-muted">{s.emailHelp}</p>
   <button className="min-h-11 text-sm font-semibold text-forest underline" type="button" onClick={async()=>{const value=draft();if(!value)return;try{await navigator.clipboard.writeText(value.body);setNotice(s.copied);}catch{setNotice(s.copyFailed);}}}>{s.copy}</button>
   {notice&&<p role="status" className="rounded-xl bg-sand p-3 text-sm text-forest">{notice}</p>}
  </form>
 </div>;
}
