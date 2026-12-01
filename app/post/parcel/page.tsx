"use client";
import { ShoppingParcelFields } from '@/components/ShoppingFields';
import { shoppingParcelSchema, type PurchaseMode } from '@/lib/shopping';
import { shoppingCopy } from '@/lib/locales/shopping';
import { helpCopy } from '@/lib/locales/help';

import { readPostRoute, safeReturnPath } from "@/lib/routes";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowRight } from "lucide-react";
import CountrySelect from "@/components/CountrySelect";
import WhatsAppButton from "@/components/WhatsAppButton";
import {
  parcelSchema, zodErrors, touchedErrors, FieldErrors,
} from "@/lib/validation";
import {
  addParcel, fetchParcelById, hasDuplicateParcel, updateParcel,
} from "@/lib/db";
import { useSession, fetchIsMember } from "@/lib/auth";
import ParcelContentsFields from "@/components/ParcelContentsFields";
import ParcelWeightField from "@/components/ParcelWeightField";
import { parcelDetailsSchema } from "@/lib/parcelContents";
import { parcelContentsCopy } from "@/lib/locales/parcelContents";
import { useLang, useT } from "@/lib/i18n";
import { journeyCopy } from "@/lib/locales/journey";
import { categoryNames } from "@/lib/locales/parcelContents";
import { emptyParcelForm, parcelDraftKey, readParcelDraft, hasParcelDraft, type ParcelDraft } from "@/lib/parcelDraft";
import { displayWeight } from "@/lib/parcelContents";
import { label } from "@/lib/countries";
import { formatBookingDate } from "@/lib/deliveryOffers";
import { ParcelCategory } from "@/lib/types";
import ContentsDeclaration from "@/components/ContentsDeclaration";
import { briefDeclaration, declarationSchema, emptyDeclaration } from "@/lib/parcelSafety";
import { fetchDeclaration } from "@/lib/safetyDb";
import { safetyCopy } from "@/lib/locales/safety";
import { deliveryCostCopy } from "@/lib/locales/deliveryCosts";



const PARCEL_FIELDS = ['productUrl',"description", "cats", "packageType", "itemCount", "weightKg"];
const ROUTE_FIELDS = ["fromCountry", "fromCity", "toCountry", "toCity", "neededBy", "budgetUsd"];
const FIELD_ORDER = [...PARCEL_FIELDS, ...ROUTE_FIELDS];

function focusFirstInvalid(errs: FieldErrors) {
  const first = FIELD_ORDER.find((k) => errs[k]);
  if (!first) return;
  const el = document.getElementById(first);
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "center" });
}

function PostParcelForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { session, loading } = useSession();
  const t = useT();
  const { lang } = useLang();
  const s = safetyCopy[lang];
  const j = journeyCopy[lang];
  const shop = shoppingCopy[lang];
  const [purchaseMode,setPurchaseMode]=useState<PurchaseMode>('parcel');
  const [productUrl,setProductUrl]=useState('');
  const [step, setStep] = useState(0);
  const [draftUserId, setDraftUserId] = useState<string>();
  const [pendingDraft, setPendingDraft] = useState<ParcelDraft | null>(null);
  const [draftState, setDraftState] = useState<'none'|'saved'|'failed'>('none');
  const posted = useRef(false);

  const [declaration, setDeclaration] = useState(emptyDeclaration);
  const [uploading, setUploading] = useState(false);
  const [declarationLoading, setDeclarationLoading] = useState(!!params.get("edit"));
  const [declarationLoadError, setDeclarationLoadError] = useState(false);
  const [declarationAttempt, setDeclarationAttempt] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  // Which fields the member has actually finished with. Nothing complains
  // until you have been there.
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [form, setForm] = useState(emptyParcelForm);
  const [details, setDetails] = useState({ itemCount: "", packageType: "" });
  const [weightKind, setWeightKind] = useState<"measured"|"estimated">("estimated");
  const pc = parcelContentsCopy[lang];
  const [cats, setCats] = useState<ParcelCategory[]>([]);
  const [minDate, setMinDate] = useState("");
  // Set when the member already has an open parcel on this route and deadline;
  // the next submit is taken as "yes, it really is a second parcel".
  const [dupWarning, setDupWarning] = useState(false);
  const editId = params.get("edit");

  useEffect(() => {
    if (loading) return;
    if (!session) {
      router.replace(`/auth?next=${encodeURIComponent("/post/parcel" + window.location.search)}`);
      return;
    }
    // Posting is a member action (enforced server-side by RLS too).
    fetchIsMember().then((member) => {
      if (!member) router.replace("/pricing?reason=post");
    });
  }, [loading, session, router]);

  useEffect(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    setMinDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
  }, []);

  // Load the editable parcel once per account/attempt, preserving optional photos.
  const userId = session?.userId;
  useEffect(() => {
    if (!editId || !userId) return;
    let active = true;
    setDeclarationLoading(true);
    setDeclarationLoadError(false);
    Promise.all([fetchParcelById(editId), fetchDeclaration(editId)]).then(([p, d]) => {
      if (!active) return;
      if (!p) throw new Error("Parcel unavailable");
      setForm({ fromCountry: p.fromCountry, fromCity: p.fromCity, toCountry: p.toCountry, toCity: p.toCity,
        neededBy: p.neededBy, weightKg: p.weightKg == null ? "" : String(p.weightKg), description: p.description, budgetUsd: String(p.budgetUsd) });
      setPurchaseMode(p.purchaseMode ?? 'parcel'); setProductUrl(p.productUrl ?? '');
      setCats(p.categories);
      setDetails({ itemCount: p.itemCount == null ? "" : String(p.itemCount), packageType: p.packageType ?? "" });
      setWeightKind(p.weightKind ?? "estimated");
      setDeclaration(briefDeclaration(p.description, { photoPaths: d?.photo_paths ?? [], items: [], attested: false }));
    }).catch(() => { if (active) setDeclarationLoadError(true); }).finally(() => { if (active) setDeclarationLoading(false); });
    return () => { active = false; };
  }, [editId, userId, declarationAttempt]);

  const query = params.toString();
  useEffect(() => {
    if (!userId) return;
    if (editId) { setPendingDraft(null); setDraftUserId(undefined); return; }
    posted.current = false;
    setForm({ ...emptyParcelForm(), ...readPostRoute(new URLSearchParams(query)) });
    const shopping = new URLSearchParams(query).get('mode') === 'shopping';
    setPurchaseMode(shopping ? 'online_purchase' : 'parcel'); setProductUrl('');
    setDetails({ itemCount: shopping ? '1' : '', packageType: shopping ? 'not_sure' : '' }); setCats([]); setStep(0);
    setDeclaration(emptyDeclaration()); setWeightKind('estimated'); setErrors({}); setTouched({});
    try {
      const draft = readParcelDraft(localStorage.getItem(parcelDraftKey(userId)));
      setPendingDraft(draft);
      if (!draft) localStorage.removeItem(parcelDraftKey(userId));
      setDraftState('none');
    } catch { setPendingDraft(null); setDraftState('failed'); }
    setDraftUserId(`${userId}:${query}`);
  }, [userId, editId, query]);

  useEffect(() => {
    if (!userId || editId || draftUserId !== `${userId}:${query}` || pendingDraft || posted.current) return;
    const draft: ParcelDraft = { version: 1, savedAt: Date.now(), shopping:{purchaseMode,productUrl}, form, details, categories: cats, weightKind, step };
    if (!hasParcelDraft(draft)) return;
    try { localStorage.setItem(parcelDraftKey(userId), JSON.stringify(draft)); setDraftState('saved'); }
    catch { setDraftState('failed'); }
  }, [userId, editId, query, draftUserId, pendingDraft, form, details, cats, weightKind, step, purchaseMode, productUrl]);

  function resumeDraft() {
    if (!pendingDraft) return;
    setPurchaseMode(pendingDraft.shopping.purchaseMode); setProductUrl(pendingDraft.shopping.productUrl);
    setForm(pendingDraft.form); setDetails(pendingDraft.details); setCats(pendingDraft.categories);
    setWeightKind(pendingDraft.weightKind); setStep(pendingDraft.step);
    setDeclaration(briefDeclaration(pendingDraft.form.description, emptyDeclaration()));
    setPendingDraft(null);
  }
  function discardDraft() {
    if (userId) { try { localStorage.removeItem(parcelDraftKey(userId)); setDraftState('none'); } catch { setDraftState('failed'); } }
    setPendingDraft(null);
  }
  function revealErrors(errs: FieldErrors) {
    setErrors(errs);
    const first = FIELD_ORDER.find(k => errs[k]);
    if (first) setStep(PARCEL_FIELDS.includes(first) ? 0 : 1);
    requestAnimationFrame(() => focusFirstInvalid(errs));
  }
  function advanceStep() {
    const parsed = parcelSchema.safeParse(form);
    const all = parsed.success ? {} : zodErrors(parsed.error);
    const keys = step === 0 ? PARCEL_FIELDS : ROUTE_FIELDS;
    const errs: FieldErrors = Object.fromEntries(Object.entries(all).filter(([key]) => keys.includes(key)));
    if (step === 0) {
      if(!shoppingParcelSchema.safeParse({purchaseMode,productUrl:purchaseMode==='parcel'?'':productUrl}).success || (purchaseMode==='online_purchase' && !details.itemCount.trim())) errs.productUrl=shop.invalidLink;
      if (!cats.length) errs.cats = pc.choose;
      const checked = parcelDetailsSchema.safeParse({ ...details, weightKind: form.weightKg ? weightKind : null });
      if (!checked.success) for (const issue of checked.error.issues) errs[String(issue.path[0])] = pc.detailsError;
    }
    setTouched(current => ({ ...current, ...Object.fromEntries(keys.map(k => [k, true])) }));
    if (Object.keys(errs).length) { revealErrors(errs); return; }
    setErrors({}); setStep(current => Math.min(current + 1, 2));
    requestAnimationFrame(() => document.getElementById('parcel-step-title')?.focus());
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (step < 2) { advanceStep(); return; }
    const parsed = parcelSchema.safeParse(form);
    if (!parsed.success) {
      const errs = zodErrors(parsed.error);
      setTouched((t) => ({ ...t, ...Object.fromEntries(FIELD_ORDER.map((f) => [f, true])) }));
      revealErrors(errs);
      return;
    }
    if(!shoppingParcelSchema.safeParse({purchaseMode,productUrl:purchaseMode==='parcel'?'':productUrl}).success || (purchaseMode==='online_purchase' && !details.itemCount.trim())) {revealErrors({productUrl:shop.invalidLink});return;}
    const parsedDetails = parcelDetailsSchema.safeParse({ ...details, weightKind: parsed.data.weightKg == null ? null : weightKind });
    if (!cats.length || !parsedDetails.success) {
      const errs: FieldErrors = !cats.length ? { cats: pc.choose } : { packageType: pc.detailsError };
      revealErrors(errs); return;
    }
    if (!declarationSchema.safeParse(briefDeclaration(form.description, declaration)).success) {
      setErrors({ _submit: s.invalid });
      document.getElementById("parcel-declaration")?.scrollIntoView({ block: "center" });
      return;
    }
    if (!session || submitting || uploading || declarationLoading || declarationLoadError) return;
    setSubmitting(true);
    try {
      if (!editId && !dupWarning && (await hasDuplicateParcel(parsed.data))) {
        setDupWarning(true);
        setSubmitting(false);
        return;
      }
      if (editId) {
        await updateParcel(editId, { ...parsed.data, categories: cats, ...parsedDetails.data, purchaseMode, productUrl:purchaseMode==='parcel'?'':productUrl.trim(), declaration });
      } else {
        const postedId = await addParcel({ ...parsed.data, categories: cats, ...parsedDetails.data, purchaseMode, productUrl:purchaseMode==='parcel'?'':productUrl.trim(), declaration });
        posted.current = true;
        try { localStorage.removeItem(parcelDraftKey(session.userId)); } catch { /* Posting succeeded even when browser storage is unavailable. */ }
        router.push(`/dashboard/listings?kind=parcel&id=${postedId}&posted=1`);
        return;
      }
      router.push(editId && params.get("next") ? safeReturnPath(params.get("next")) : "/parcels");
    } catch (e) {
      setErrors({ _submit: e && typeof e === "object" && "message" in e ? String(e.message) : t.postParcel.submitError });
      setSubmitting(false);
    }
  }

  useEffect(() => { setDupWarning(false); }, [form.fromCountry, form.toCountry, form.neededBy]);

  // Clear stale submit errors as soon as the sender corrects the form/checkbox.
  useEffect(() => {
    setErrors(current => {
      const next = touchedErrors(parcelSchema, form, touched);
      // These controls are validated separately; keep their messages until the
      // member changes the selection instead of clearing them on the next render.
      for (const key of ["cats", "packageType", "itemCount"]) {
        if (current[key]) next[key] = current[key];
      }
      return next;
    });
  }, [form, touched, declaration]);

  const set = (k: string) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (k === "weightKg") setDeclaration(d=>({...d,attested:false}));
    if (k === "description") setDeclaration((d) => briefDeclaration(v, { ...d, attested: false }));
  };

  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));
  const cls = (k: string) => (errors[k] ? "field field-invalid" : "field");
  const err = (k: string) =>
    errors[k]
      ? { "aria-invalid": true as const, "aria-describedby": `${k}-error` }
      : {};

  if (loading || !session || (!editId && draftUserId !== `${userId}:${query}`)) return <p className="p-6" role="status">{j.loading}</p>;

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="font-display text-3xl font-bold tracking-tight text-forest md:text-4xl">
        {editId ? t.postParcel.editTitle : t.postParcel.title}
      </h1>
      <p className="mt-2 text-sm text-muted">
        {j.intro}
      </p>

      {pendingDraft && <div role="status" className="card mt-6 border-forest bg-success-bg p-5">
        <p className="font-semibold text-forest">{j.draftFound}</p>
        <p className="mt-1 truncate text-sm text-muted">{pendingDraft.form.description}</p>
        <div className="mt-3 flex flex-wrap gap-2"><button className="btn-primary" onClick={resumeDraft}>{j.resume}</button><button className="btn-ghost" onClick={discardDraft}>{j.discard}</button></div>
      </div>}
      {!pendingDraft && <form onSubmit={submit} className="card mt-6 p-5 sm:p-8" noValidate>
        <ol aria-label={j.intro} className="mb-6 grid grid-cols-3 gap-3 text-xs sm:text-sm">
          {j.steps.map((name, index) => <li key={name} aria-current={step === index ? 'step' : undefined} className={`border-t-4 pt-2 ${step >= index ? 'border-forest text-forest' : 'border-line text-muted'}`}><span className="font-semibold">{index + 1}. {name}</span></li>)}
        </ol>
        <h2 id="parcel-step-title" tabIndex={-1} className="mb-5 text-xl font-bold text-forest">{j.steps[step]}</h2>
        <div hidden={step !== 1}>
        {purchaseMode==='online_purchase' && <p className="mb-4 rounded-xl bg-sand p-3 text-sm text-forest">{shop.routeHint}</p>}
        {/* Location */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="fromCountry" className="field-label">{t.postTrip.fromCountry}</label>
            <div className={errors.fromCountry ? "[&>select]:border-danger" : undefined}>
              <CountrySelect id="fromCountry" value={form.fromCountry} onChange={(v) => { set("fromCountry")(v); touch("fromCountry")(); }} />
            </div>
            {errors.fromCountry && (
              <p id="fromCountry-error" className="field-error">{errors.fromCountry}</p>
            )}
          </div>
          <div>
            <label htmlFor="fromCity" className="field-label">{t.postTrip.fromCity}</label>
            <input
              id="fromCity"
              className={cls("fromCity")}
              value={form.fromCity}
              onChange={(e) => set("fromCity")(e.target.value)}
              onBlur={touch("fromCity")}
              placeholder={t.postTrip.cityFromPlaceholder}
              {...err("fromCity")}
            />
            {errors.fromCity && (
              <p id="fromCity-error" className="field-error">{errors.fromCity}</p>
            )}
          </div>
          <div>
            <label htmlFor="toCountry" className="field-label">{t.postTrip.toCountry}</label>
            <div className={errors.toCountry ? "[&>select]:border-danger" : undefined}>
              <CountrySelect id="toCountry" value={form.toCountry} onChange={(v) => { set("toCountry")(v); touch("toCountry")(); }} />
            </div>
            {errors.toCountry && (
              <p id="toCountry-error" className="field-error">{errors.toCountry}</p>
            )}
          </div>
          <div>
            <label htmlFor="toCity" className="field-label">{t.postTrip.toCity}</label>
            <input
              id="toCity"
              className={cls("toCity")}
              value={form.toCity}
              onChange={(e) => set("toCity")(e.target.value)}
              onBlur={touch("toCity")}
              placeholder={t.postTrip.cityToPlaceholder}
              {...err("toCity")}
            />
            {errors.toCity && (
              <p id="toCity-error" className="field-error">{errors.toCity}</p>
            )}
          </div>
        </div>

        {/* Details */}
        <div className="mt-6 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
          <div>
            <label htmlFor="neededBy" className="field-label">{t.postParcel.neededBy}</label>
            <input
              id="neededBy"
              type="date"
              min={minDate || undefined}
              className={cls("neededBy")}
              value={form.neededBy}
              onChange={(e) => set("neededBy")(e.target.value)}
              onBlur={touch("neededBy")}
              {...err("neededBy")}
            />
            {errors.neededBy && (
              <p id="neededBy-error" className="field-error">{errors.neededBy}</p>
            )}
          </div>

          <div>
            <label htmlFor="budgetUsd" className="field-label">{t.postParcel.budget}</label>
            <input
              id="budgetUsd"
              type="number"
              min={1}
              max={2000}
              step={1}
              inputMode="decimal"
              className={cls("budgetUsd")}
              value={form.budgetUsd}
              onChange={(e) => set("budgetUsd")(e.target.value)}
              onBlur={touch("budgetUsd")}
              {...err("budgetUsd")}
              placeholder="20"
              aria-describedby={errors.budgetUsd ? "budgetUsd-error budgetUsd-hint" : "budgetUsd-hint"}
            />
            {errors.budgetUsd && (
              <p id="budgetUsd-error" className="field-error">{errors.budgetUsd}</p>
            )}
            <p id="budgetUsd-hint" className="mt-1 text-xs text-muted">{purchaseMode === 'online_purchase' ? shop.budget : helpCopy[lang].budgetExample}</p>
            <a href="/compare-delivery-costs" target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center text-xs font-semibold text-forest underline underline-offset-4">{deliveryCostCopy[lang].formLink}</a>
          </div>
        </div>

        </div>
        <div hidden={step !== 0}>
          <ShoppingParcelFields mode={purchaseMode} url={productUrl} onMode={v=>{setPurchaseMode(v);setErrors({});if(v==='online_purchase'){setDetails(d=>({...d,packageType:d.packageType||'not_sure',itemCount:d.itemCount||'1'}));}}} onUrl={v=>{setProductUrl(v);setErrors({});}} error={errors.productUrl}/>
          <ParcelContentsFields compact itemCountRequired={purchaseMode === 'online_purchase'} categories={cats} onCategories={v => { setCats(v); setErrors({}); setDeclaration(d => ({...d,attested:false})); }} description={form.description} onDescription={set("description")} itemCount={details.itemCount} packageType={details.packageType} onDetails={(key,value) => { setDetails(d => ({...d,[key]:value})); setErrors({}); setDeclaration(d => ({...d,attested:false})); }} error={errors.cats || errors.description || errors.packageType || errors.itemCount} />
        </div>
        <div hidden={step !== 0} className="mt-5 max-w-sm">          <ParcelWeightField value={form.weightKg} onChange={set("weightKg")} kind={weightKind} onKind={setWeightKind} error={errors.weightKg} /></div>
        <div hidden={step !== 2}>
          <p className="mb-4 text-sm text-muted">{j.reviewHelp}</p>
          {purchaseMode==='online_purchase'&&<div className="mb-4 rounded-xl bg-success-bg p-4 text-sm text-forest"><p className="font-semibold">{shop.purchase}</p><p className="mt-1 break-all">{productUrl}</p><p className="mt-2">{shop.wait}</p><p className="mt-2">{shop.budget}</p></div>}
          <div className="rounded-xl bg-sand p-4">
            <div className="flex items-start justify-between gap-3"><h3 className="break-words font-semibold text-forest">{form.description}</h3><button type="button" className="shrink-0 text-sm underline" onClick={() => setStep(0)}>{j.edit}</button></div>
            <p className="mt-2 text-sm text-muted">{cats.map(c => categoryNames[lang][c]).join(', ')}</p>
            <p className="mt-1 text-sm text-muted">{details.packageType && pc[details.packageType as keyof typeof pc] as string} · {Number(form.weightKg) > 0 ? displayWeight(Number(form.weightKg)) : j.weightUnknown}{Number(details.itemCount)>0 ? ` · ${pc.items(Number(details.itemCount))}` : ''}</p>
          </div>
          <div className="mt-3 rounded-xl bg-sand p-4">
            <div className="flex items-start justify-between gap-3"><p className="font-semibold text-forest">{form.fromCity} → {form.toCity}</p><button type="button" className="shrink-0 text-sm underline" onClick={() => setStep(1)}>{j.edit}</button></div>
            <p className="mt-1 text-sm text-muted">{label(form.fromCountry)} → {label(form.toCountry)}</p>
            <p className="mt-2 text-sm">{t.postParcel.neededBy}: {formatBookingDate(form.neededBy, lang === 'fr' ? 'fr-FR' : lang === 'sw' ? 'sw-KE' : 'en-GB')}</p>
            <p className="mt-1 text-sm">{j.budget}: USD {form.budgetUsd}</p>
          </div>
        <div id="parcel-declaration" className="mt-6">
          <ContentsDeclaration descriptionProvided value={declaration} onChange={setDeclaration} onBusy={setUploading} disabled={submitting || uploading || declarationLoading || declarationLoadError} />
          {declarationLoadError && <div className="mt-3"><p role="alert" className="field-error">{s.loadError}</p><button type="button" className="btn-ghost mt-2" onClick={() => setDeclarationAttempt((n) => n + 1)}>{s.retry}</button></div>}
        </div>

        </div>
        {dupWarning && (
          <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl border border-warn bg-sand px-4 py-3 text-sm leading-relaxed">
            <AlertTriangle size={18} strokeWidth={2} aria-hidden="true" className="mt-0.5 shrink-0 text-warn" />
            <p>{t.postParcel.duplicateWarning}</p>
          </div>
        )}
        {errors._submit && (
          <p role="alert" className="field-error mt-4">{errors._submit}</p>
        )}
        <div className="mt-6 flex items-center gap-3">
        {step > 0 && <button type="button" className="btn-ghost" disabled={submitting || uploading} onClick={() => { setStep(step - 1); setErrors({}); }}>{j.back}</button>}
        <button type="submit" className="btn-accent flex-1 py-3" disabled={submitting || uploading || declarationLoading || declarationLoadError || !session || (!editId && draftUserId !== `${userId}:${query}`)}>
          {step < 2 ? j.next : editId
            ? submitting ? t.postParcel.saving : t.postParcel.save
            : submitting ? t.postParcel.posting
            : dupWarning ? t.postParcel.postAnyway : t.postParcel.post}
          <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
        </button>
        </div>
        {!editId && draftState !== 'none' && <p className="mt-4 text-xs text-muted">{draftState === 'saved' ? j.saved : j.saveFailed}</p>}
      </form>}
      <div className="mt-3 text-center"><WhatsAppButton inline /></div>
    </div>
  );
}

export default function PostParcelPage() {
  return (
    <Suspense>
      <PostParcelForm />
    </Suspense>
  );
}
