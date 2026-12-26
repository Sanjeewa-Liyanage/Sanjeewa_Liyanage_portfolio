import Script from "next/script";
import { useState } from "react";

type OAuth = {
  initTokenClient(options: {
    client_id: string;
    scope: string;
    callback: (result: { access_token?: string }) => void;
    error_callback: () => void;
  }): { requestAccessToken(): void };
};

const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
const day = (ago: number) => new Date(Date.now() - ago * 86400000).toISOString().slice(0, 10);

export default function Report({ search, property, site }: { search: boolean; property: string; site: string }) {
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState<string[][]>([]);
  const labels = search ? ["Query", "Clicks", "Impressions", "Position"] : ["Channel", "Users", "Sessions", "Views"];

  async function load(token?: string) {
    if (!token) return setStatus("Google access was declined.");
    try {
      const url = search
        ? "https://www.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(site) + "/searchAnalytics/query"
        : "https://analyticsdata.googleapis.com/v1beta/properties/" + property + ":runReport";
      const body = search
        ? { startDate: day(30), endDate: day(3), dimensions: ["query"], rowLimit: 20 }
        : {
            dateRanges: [{ startDate: "28daysAgo", endDate: "yesterday" }],
            dimensions: [{ name: "sessionDefaultChannelGroup" }],
            metrics: ["activeUsers","sessions","screenPageViews"].map(name => ({ name })),
            limit: "20",
          };
      const response = await fetch(url, {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        const message = payload?.error?.message || response.statusText;
        const reason = payload?.error?.details?.find((item: { reason?: string }) => item.reason)?.reason;
        const hint = reason === "SERVICE_DISABLED"
          ? "Enable the API in the OAuth client's Google Cloud project."
          : reason === "ACCESS_TOKEN_SCOPE_INSUFFICIENT" || response.status === 401
            ? "Reconnect Google and approve the requested read access."
            : response.status === 403 || response.status === 404
              ? search
                ? "Check the exact Search Console property and account permissions."
                : "Compare GA_PROPERTY_ID with Admin → Property details and check Google account access."
              : "";
        setStatus(`Google HTTP ${response.status} ${reason || ""} — ${message} ${hint}`);
        return;
      }
      const data = await response.json();
      const results = search
        ? data.rows?.map((r: { keys: string[]; clicks: number; impressions: number; position: number }) =>
            [r.keys[0], String(r.clicks), String(r.impressions), r.position.toFixed(1)])
        : data.rows?.map((r: { dimensionValues: {value:string}[]; metricValues: {value:string}[] }) =>
            [...r.dimensionValues,...r.metricValues].map(v => v.value));
      setRows(results || []);
      setStatus(results?.length ? "" : "No data for this period.");
    } catch (error) {
      setStatus(error instanceof Error && error.name === "TimeoutError"
        ? "Google took longer than 20 seconds. Try again."
        : "Could not load the Google response. Check your connection and browser content blockers.");
    }
  }

  function connect() {
    const google = (window as Window & { google?: { accounts: { oauth2: OAuth } } }).google;
    if (!google || !clientId) return;
    setRows([]);
    setStatus("Waiting for Google…");
    google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/" + (search ? "webmasters.readonly" : "analytics.readonly"),
      callback: result => void load(result.access_token),
      error_callback: () => setStatus("Google authorization closed or blocked."),
    }).requestAccessToken();
  }

  return <section>
    <h2>{search ? "Top search queries" : "Traffic by channel"}</h2>
    <p>28 days ending {search ? day(3) : "yesterday"} · {search ? site : "GA4 property " + property}</p>
    {!clientId || (!search && !/^\d+$/.test(property)) ?
      <p>Setup required. Configure {!clientId && "NEXT_PUBLIC_GOOGLE_CLIENT_ID "}{!search && !/^\d+$/.test(property) && "GA_PROPERTY_ID"} to enable reports.</p> :
      <>
        <Script src="https://accounts.google.com/gsi/client" onReady={() => setReady(true)} onError={() => setStatus("Google sign-in failed to load.")} />
        <button disabled={!ready} onClick={connect}>Connect Google and load report</button>
      </>}
    <p role="status">{status}</p>
    {!!rows.length && <div className="overflow-auto"><table className="w-full text-left">
      <thead><tr>{labels.map(label => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row[0]}>{row.map((cell,i) => <td key={i}>{cell}</td>)}</tr>)}</tbody>
    </table></div>}
  </section>;
}
