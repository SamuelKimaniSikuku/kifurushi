import { ALL_COUNTRIES } from "./countries";

export interface RouteFilters {
  from: string;
  to: string;
  date: string;
  month: string;
  sort: "date" | "price" | "budget";
  parcelType?: "all" | "parcel" | "online_purchase";
  shoppingOnly?: boolean;
}

const countryCodes = new Set(ALL_COUNTRIES.map((country) => country.code));
const country = (value: string | null) => countryCodes.has(value ?? "") ? value! : "";

export function isTravelMonth(value: string): boolean {
  return /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function readRouteFilters(params: Pick<URLSearchParams, "get">, path: "/trips" | "/parcels" = "/trips"): RouteFilters {
  const date = params.get("date") ?? "";
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
  const month = params.get("month") ?? "";
  const validMonth = path === "/trips" && isTravelMonth(month);
  const sort = params.get("sort");
  const parcelType = params.get("type");
  return {
    from: country(params.get("from")), to: country(params.get("to")),
    date: !validMonth && validDate ? date : "",
    month: validMonth ? month : "",
    sort: sort === "price" || sort === "budget" ? sort : "date",
    ...(path === "/parcels" ? { parcelType: parcelType === "parcel" || parcelType === "online_purchase" ? parcelType : "all" as const } : {}),
    ...(path === "/trips" && params.get("shopping") === "1" ? { shoppingOnly: true } : {}),
  };
}

export function browseHref(path: "/trips" | "/parcels", filters: Partial<RouteFilters> = {}) {
  const params = new URLSearchParams();
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (path === "/trips" && filters.month && isTravelMonth(filters.month)) params.set("month", filters.month);
  else if (filters.date) params.set("date", filters.date);
  if (filters.sort && filters.sort !== "date") params.set("sort", filters.sort);
  if (path === "/parcels" && (filters.parcelType === "parcel" || filters.parcelType === "online_purchase")) params.set("type", filters.parcelType);
  if (path === "/trips" && filters.shoppingOnly) params.set("shopping", "1");
  return params.size ? `${path}?${params}` : path;
}

export function postHref(kind: "trip" | "parcel", filters: Pick<RouteFilters, "from" | "to">) {
  const params = new URLSearchParams();
  if (countryCodes.has(filters.from)) params.set("fromCountry", filters.from);
  if (countryCodes.has(filters.to)) params.set("toCountry", filters.to);
  return params.size ? `/post/${kind}?${params}` : `/post/${kind}`;
}

export function readPostRoute(params: Pick<URLSearchParams, "get">) {
  const fromCountry = country(params.get("fromCountry"));
  const toCountry = country(params.get("toCountry"));
  return {
    ...(fromCountry ? { fromCountry, fromCity: params.get("fromCity") ?? "" } : {}),
    ...(toCountry ? { toCountry, toCity: params.get("toCity") ?? "" } : {}),
  };
}

/** Only relative paths within this app may be used after authentication. */
export function safeReturnPath(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u0020]/.test(value)) return "/dashboard";
  try {
    const url = new URL(value, "https://www.kifurushiapp.com");
    const decodedPath = decodeURIComponent(url.pathname);
    if (decodedPath.startsWith("//") || /[\\\u0000-\u001f]/.test(decodedPath)) return "/dashboard";
    if (url.origin !== "https://www.kifurushiapp.com" || /^\/auth\/?$/.test(decodedPath)) return "/dashboard";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return "/dashboard"; }
}

/** Keep the requested section when an existing member signs in. */
export function signInHref(returnTo: string) {
  return `/auth?mode=signin&next=${encodeURIComponent(safeReturnPath(returnTo))}`;
}

/** Carry the destination in the query: email auth uses the URL fragment for tokens. */
export function emailAuthReturnUrl(origin: string, returnTo: string) {
  const url = new URL("/dashboard", origin);
  url.searchParams.set("returnTo", safeReturnPath(returnTo));
  return url.toString();
}
export function readEmailAuthReturn(search: string): string | null {
  const value = new URLSearchParams(search).get("returnTo");
  if (value === null) return null;
  const url = new URL(safeReturnPath(value), "https://www.kifurushiapp.com");
  url.searchParams.delete("returnTo");
  return `${url.pathname}${url.search}${url.hash}`;
}
