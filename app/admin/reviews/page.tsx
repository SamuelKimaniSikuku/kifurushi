"use client";
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {supabase} from '@/lib/supabase';
import AdminSecurity from '@/components/AdminSecurity';
import type {PlatformReview} from '@/lib/platformReviews';
type Feedback=PlatformReview&{member_name:string|null};
function FeedbackPage(){
 const [items,setItems]=useState<Feedback[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(false),[more,setMore]=useState(false);
 const load=useCallback(async(before?:string)=>{setLoading(true);setError(false);const{data,error}=await supabase.rpc('admin_platform_reviews',{p_before:before??null});if(error)setError(true);else{setItems(current=>before?[...current,...data]:data);setMore(data.length===100);}setLoading(false);},[]);
 useEffect(()=>{void load();},[load]);
 return <main className="mx-auto max-w-3xl px-4 py-10"><Link href="/dashboard#account" className="text-sm underline">Back to account</Link><h1 className="mt-4 text-3xl font-bold text-forest">Kifurushi feedback</h1><p className="mt-2 text-sm text-muted">Private feedback about the platform. This does not change traveller ratings. Only feature comments with permission, using the member’s first name. Reviews are never published automatically.</p>
 <button className="btn-ghost mt-4" disabled={loading} onClick={()=>void load()}>Refresh</button>
 {error&&<p role="alert" className="field-error mt-4">Could not load feedback. Confirm administrator access and try again.</p>}
 {!loading&&!error&&items.length===0&&<p className="mt-6">No feedback yet.</p>}
 <div className="mt-6 space-y-4">{items.map(r=><article key={r.user_id} className="card p-5"><div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold text-forest">{r.member_name??'Member'}</h2><p aria-label={`${r.rating} out of 5 stars`} className="text-gold-deep">{'★'.repeat(r.rating)}{'☆'.repeat(5-r.rating)}</p></div><p className="mt-1 text-xs text-muted">{new Date(r.created_at).toLocaleDateString()} · Updated {new Date(r.updated_at).toLocaleDateString()}</p><p className="my-3 whitespace-pre-wrap break-words">{r.comment||'Rating only'}</p><p className={`text-sm font-semibold ${r.feature_consent?'text-forest':'text-muted'}`}>{r.feature_consent?'Permission to feature comment with first name':'Private feedback — no permission to feature'}</p></article>)}</div>
 {loading&&<p className="mt-6" role="status">Loading…</p>}
 {more&&<button className="btn-ghost mt-5" disabled={loading} onClick={()=>void load(items[items.length-1]?.created_at)}>Load more</button>}
 </main>;
}
export default function Page(){return <AdminSecurity><FeedbackPage/></AdminSecurity>;}
