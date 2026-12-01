"use client";
import { ShoppingTripFields } from '@/components/ShoppingFields';
import { shoppingTripSchema } from '@/lib/shopping';
import { shoppingCopy } from '@/lib/locales/shopping';
import { helpCopy } from '@/lib/locales/help';

import { readPostRoute, safeReturnPath } from "@/lib/routes";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowRight, Check, Plane, ShieldCheck } from "lucide-react";
import CountrySelect from "@/components/CountrySelect";
import {
  tripSchema, zodErrors, touchedErrors, FieldErrors,
} from "@/lib/validation";
import CorridorHint from "@/components/CorridorHint";
import { WaitingParcels } from "@/components/PrePostMatches";
import {
  addTrip, CorridorFit, fetchTripById, fitForTrip, hasDuplicateTrip, updateTrip,
} from "@/lib/db";
import { useSession, fetchIsMember } from "@/lib/auth";
import { useLang, useT } from "@/lib/i18n";
import { deliveryCostCopy } from "@/lib/locales/deliveryCosts";
import { CATEGORY_LABELS, ParcelCategory } from "@/lib/types";

import { categoryNames, parcelContentsCopy } from "@/lib/locales/parcelContents";

const ALL_CATEGORIES = Object.keys(CATEGORY_LABELS) as ParcelCategory[];

const FIELD_ORDER = [
  "fromCountry",
  "fromCity",
  "toCountry",
  "toCity",
  "departDate",
  "spaceKg",
  "pricePerKg",
  "cats",
  "notes",
];

function focusFirstInvalid(errs: FieldErrors) {
  const first = FIELD_ORDER.find((k) => errs[k]);
  if (!first) return;
  const el = document.getElementById(first);
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "center" });
}

function PostTripForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { session, loading } = useSession();
  const t = useT();
  const { lang } = useLang();
  const pc = parcelContentsCopy[lang];
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  // Which fields the member has actually finished with. Nothing complains
  // until you have been there.
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [form, setForm] = useState({
    fromCountry: "", fromCity: "", toCountry: "", toCity: "",
    departDate: "", spaceKg: "10", pricePerKg: "9", notes: "",
  });
  const [acceptsShopping,setAcceptsShopping]=useState(false);
  const [shoppingReceiveBy,setShoppingReceiveBy]=useState('');
  const [shoppingError,setShoppingError]=useState('');
  const [cats, setCats] = useState<ParcelCategory[]>([]);
  const [minDate, setMinDate] = useState("");
  // Set when the member already has an open trip on this route and date; the
  // next submit is taken as "yes, it really is a second trip".
  const [dupWarning, setDupWarning] = useState(false);
  const editId = params.get("edit");

  useEffect(() => {
    if (loading) return;
    if (!session) {
      router.replace(`/auth?next=${encodeURIComponent("/post/trip" + window.location.search)}`);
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

  // Editing an existing trip: load it into the form.
  useEffect(() => {
    if (!editId) return;
    fetchTripById(editId)
      .then((trip) => {
        if (!trip) return;
        setForm({
          fromCountry: trip.fromCountry,
          fromCity: trip.fromCity,
          toCountry: trip.toCountry,
          toCity: trip.toCity,
          departDate: trip.departDate,
          spaceKg: String(trip.spaceKg),
          pricePerKg: String(trip.pricePerKg),
          notes: trip.notes,
        });
        setAcceptsShopping(trip.acceptsShopping ?? false); setShoppingReceiveBy(trip.shoppingReceiveBy ?? '');
        setCats(trip.categoriesAccepted);
      })
      .catch(() => {});
  }, [editId]);

  // Keep the selected route when arriving from browsing or signing in.
  useEffect(() => {
    if (editId) return;
    const route = readPostRoute(params);
    if (Object.keys(route).length) setForm((current) => ({ ...current, ...route }));
  }, [params, editId]);

  function toggleCat(c: ParcelCategory) {
    setCats((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = tripSchema.safeParse(form);
    if (!parsed.success) {
      const errs = zodErrors(parsed.error);
      setTouched((t) => ({ ...t, ...Object.fromEntries(FIELD_ORDER.map((f) => [f, true])) }));
      setErrors(errs);
      focusFirstInvalid(errs);
      return;
    }
    if (cats.length === 0) {
      const errs = { cats: t.postTrip.categoriesError };
      setErrors(errs);
      focusFirstInvalid(errs);
      return;
    }
    if(!shoppingTripSchema.safeParse({acceptsShopping,shoppingReceiveBy,departDate:form.departDate}).success){setShoppingError(shoppingCopy[lang].invalidDeadline);document.getElementById('shoppingReceiveBy')?.focus();return;}
    if (!session || submitting) return;
    setSubmitting(true);
    try {
      if (!editId && !dupWarning && (await hasDuplicateTrip(parsed.data))) {
        setDupWarning(true);
        setSubmitting(false);
        return;
      }
      if (editId) {
        await updateTrip(editId, { ...parsed.data, categoriesAccepted: cats, acceptsShopping, shoppingReceiveBy:acceptsShopping?shoppingReceiveBy:null });
      } else {
        const postedId = await addTrip({ ...parsed.data, categoriesAccepted: cats, acceptsShopping, shoppingReceiveBy:acceptsShopping?shoppingReceiveBy:null });
        router.push(`/dashboard/listings?kind=trip&id=${postedId}&posted=1`);
        return;
      }
      // Return to the updated listing and its current recommendations.
      router.push(editId && params.get('next') ? safeReturnPath(params.get('next')) : editId ? `/dashboard/listings?kind=trip&id=${editId}` : "/trips");
    } catch (e) {
      setErrors({ _submit: e && typeof e === "object" && "message" in e ? String(e.message) : t.postTrip.submitError });
      setSubmitting(false);
    }
  }

  // Which parcels already waiting on this route does the chosen date serve?
  // Debounced because it fires on every keystroke in the date field.
  const [fit, setFit] = useState<CorridorFit | null>(null);
  useEffect(() => {
    const { fromCountry, toCountry, departDate } = form;
    if (!fromCountry || !toCountry || !departDate) {
      setFit(null);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      fitForTrip(fromCountry, toCountry, departDate, cats, {acceptsShopping,shoppingReceiveBy})
        .then((f) => live && setFit(f))
        .catch(() => live && setFit(null));
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [form.fromCountry, form.toCountry, form.departDate, form, cats, acceptsShopping, shoppingReceiveBy]);

  // A changed route or date is a different trip — retract the duplicate warning.
  useEffect(() => {
    setDupWarning(false);
  }, [form.fromCountry, form.toCountry, form.departDate]);

  const daysToDeparture =
    form.departDate && minDate
      ? Math.round((Date.parse(form.departDate) - Date.parse(minDate)) / 86400000)
      : null;
  const tightDeparture =
    daysToDeparture !== null && daysToDeparture >= 0 && daysToDeparture < 7;

  // Potential carrying fees before expenses, if the advertised space is booked.
  const spaceNum = parseFloat(form.spaceKg);
  const priceNum = parseFloat(form.pricePerKg);
  const valid =
    Number.isFinite(spaceNum) && spaceNum > 0 &&
    Number.isFinite(priceNum) && priceNum > 0;
  const earnings = valid ? Math.round(spaceNum * priceNum) : 0;


  // Keep the visible errors honest as the member types: a message appears the
  // moment a touched field is wrong, and disappears the moment it is right.
  useEffect(() => {
    setErrors((prev) => {
      const live = touchedErrors(tripSchema, form, touched);
      const next: FieldErrors = { ...live };
      if (prev._submit) next._submit = prev._submit;
      return next;
    });
  }, [form, touched]);

  const set = (k: string) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));
  const cls = (k: string) => (errors[k] ? "field field-invalid" : "field");
  const err = (k: string) =>
    errors[k]
      ? { "aria-invalid": true as const, "aria-describedby": `${k}-error` }
      : {};

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="font-display text-3xl font-bold tracking-tight text-forest md:text-4xl">
        {editId ? t.postTrip.editTitle : t.postTrip.title}
      </h1>
      <p className="mt-2 text-sm text-muted">
        {t.postTrip.sub}
      </p>

      <div className="mt-5 flex items-start gap-3 rounded-2xl border border-forest bg-forest px-5 py-4 text-sm leading-relaxed text-white">
        <Plane className="mt-0.5 h-5 w-5 shrink-0 text-gold" strokeWidth={2} aria-hidden />
        <p>{t.postTrip.roleBanner}</p>
      </div>

      <form onSubmit={submit} className="card mt-6 p-6 sm:p-8" noValidate>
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
        <div className="mt-6 grid gap-4 border-t border-line pt-5 sm:grid-cols-3">
          <div>
            <label htmlFor="departDate" className="field-label">{t.postTrip.departureDate}</label>
            <input
              id="departDate"
              type="date"
              min={minDate || undefined}
              className={cls("departDate")}
              value={form.departDate}
              onChange={(e) => set("departDate")(e.target.value)}
              onBlur={touch("departDate")}
              {...err("departDate")}
            />
            {errors.departDate && (
              <p id="departDate-error" className="field-error">{errors.departDate}</p>
            )}
            {tightDeparture && !errors.departDate && (
              <p className="mt-1 text-xs text-warn">{t.postTrip.tightDeparture}</p>
            )}
          </div>
          <div>
            <label htmlFor="spaceKg" className="field-label">{t.postTrip.space}</label>
            <input
              id="spaceKg"
              type="number"
              min={0.5}
              max={46}
              step={0.5}
              inputMode="decimal"
              className={cls("spaceKg")}
              value={form.spaceKg}
              onChange={(e) => set("spaceKg")(e.target.value)}
              onBlur={touch("spaceKg")}
              {...err("spaceKg")}
              placeholder="5"
              aria-describedby={errors.spaceKg ? "spaceKg-error spaceKg-hint" : "spaceKg-hint"}
            />
            <p id="spaceKg-hint" className="mt-1 text-xs text-muted">{helpCopy[lang].spaceExample}</p>
            {errors.spaceKg && (
              <p id="spaceKg-error" className="field-error">{errors.spaceKg}</p>
            )}
          </div>
          <div>
            <label htmlFor="pricePerKg" className="field-label">{t.postTrip.pricePerKg}</label>
            <input
              id="pricePerKg"
              type="number"
              min={1}
              max={100}
              step={1}
              inputMode="decimal"
              className={cls("pricePerKg")}
              value={form.pricePerKg}
              onChange={(e) => set("pricePerKg")(e.target.value)}
              onBlur={touch("pricePerKg")}
              {...err("pricePerKg")}
              placeholder="10"
              aria-describedby={errors.pricePerKg ? "pricePerKg-error pricePerKg-hint" : "pricePerKg-hint"}
            />
            {errors.pricePerKg && (
              <p id="pricePerKg-error" className="field-error">{errors.pricePerKg}</p>
            )}
            <p id="pricePerKg-hint" className="mt-1 text-xs text-muted">
              {helpCopy[lang].priceExample}<br/>
              <a href={`/compare-delivery-costs?${new URLSearchParams({ from: form.fromCountry, to: form.toCountry })}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-forest underline underline-offset-4">{deliveryCostCopy[lang].averageLink}</a>
            </p>
          </div>
        </div>

        {/* Does the chosen departure actually serve the parcels waiting here? */}
        <CorridorHint
          fit={fit}
          mode="trip"
          onUseSuggested={(d) => set("departDate")(d)}
        />

        {/* Who is already waiting for this trip. */}
        <WaitingParcels categories={cats} acceptsShopping={acceptsShopping} shoppingReceiveBy={shoppingReceiveBy}
          fromCountry={form.fromCountry}
          toCountry={form.toCountry}
          departDate={form.departDate}
        />

        {/* Potential carrying fees */}
        {earnings > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-sand px-4 py-3.5 text-sm">
            <span className="font-semibold text-forest">
              {t.postTrip.earnBand(earnings)}
            </span>
            <span className="text-muted">{deliveryCostCopy[lang].earningsNote}</span>
          </div>
        )}

        {/* Extras */}
        <div className="mt-6 space-y-5 border-t border-line pt-5">
          <div>
            <span id="cats-label" className="field-label">{t.postTrip.categoriesLabel}</span>
            <p className="mb-3 text-sm text-muted">{pc.tripHelp}</p>
            <div className="mb-3 flex flex-wrap gap-2"><button type="button" className="btn-ghost" aria-pressed={cats.length===1 && cats[0]==="certificates"} onClick={()=>{setCats(["certificates"]);setErrors({});}}>🔒 {pc.certificatesOnly}</button><button type="button" className="btn-ghost" onClick={()=>setCats([])}>{pc.clear}</button></div>
            <div
              id="cats"
              tabIndex={-1}
              role="group"
              aria-labelledby="cats-label"
              aria-describedby={errors.cats ? "cats-error" : undefined}
              className="flex flex-wrap gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf focus-visible:ring-offset-2"
            >
              {ALL_CATEGORIES.map((c) => {
                const selected = cats.includes(c);
                return (
                  <button
                    type="button"
                    key={c}
                    onClick={() => toggleCat(c)}
                    aria-pressed={selected}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf focus-visible:ring-offset-2 ${
                      selected
                        ? "border-forest bg-forest text-white"
                        : "border-line-strong bg-white text-muted hover:border-forest hover:text-forest"
                    }`}
                  >
                    {selected && <Check size={16} strokeWidth={2} aria-hidden="true" />}
                    {categoryNames[lang][c]}
                  </button>
                );
              })}
            </div>
            {errors.cats && (
              <p id="cats-error" className="field-error">{errors.cats}</p>
            )}
          </div>

          <div>
            <label htmlFor="notes" className="field-label">{t.postTrip.notes}</label>
            <textarea
              id="notes"
              className={`${cls("notes")} min-h-[80px]`}
              value={form.notes}
              onChange={(e) => set("notes")(e.target.value)}
              onBlur={touch("notes")}
              placeholder={t.postTrip.notesPlaceholder}
              {...err("notes")}
            />
            {errors.notes && (
              <p id="notes-error" className="field-error">{errors.notes}</p>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-start gap-2.5 rounded-xl bg-sand-deep px-4 py-3 text-xs leading-relaxed text-muted">
          <ShieldCheck size={18} strokeWidth={2} aria-hidden="true" className="mt-0.5 shrink-0 text-forest" />
          <p>
            {t.postTrip.safetyNote}{" "}
            <a href="/safety" className="font-semibold underline">{t.postTrip.safetyLink}</a>.
          </p>
        </div>

        {dupWarning && (
          <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl border border-warn bg-sand px-4 py-3 text-sm leading-relaxed">
            <AlertTriangle size={18} strokeWidth={2} aria-hidden="true" className="mt-0.5 shrink-0 text-warn" />
            <p>{t.postTrip.duplicateWarning}</p>
          </div>
        )}
        <ShoppingTripFields enabled={acceptsShopping} date={shoppingReceiveBy} departDate={form.departDate} onEnabled={v=>{setAcceptsShopping(v);setShoppingError('');}} onDate={v=>{setShoppingReceiveBy(v);setShoppingError('');}} error={shoppingError}/>
        {errors._submit && (
          <p role="alert" className="field-error mt-4">{errors._submit}</p>
        )}
        <button type="submit" className="btn-primary mt-6 w-full py-3" disabled={submitting}>
          {editId
            ? submitting ? t.postTrip.saving : t.postTrip.save
            : submitting ? t.postTrip.publishing
            : dupWarning ? t.postTrip.postAnyway : t.postTrip.publish}
          <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

export default function PostTripPage() {
  return (
    <Suspense>
      <PostTripForm />
    </Suspense>
  );
}
