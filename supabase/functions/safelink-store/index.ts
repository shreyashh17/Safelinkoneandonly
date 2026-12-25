// Private SafeLink persistence bridge. The only caller is the Render backend.
// Public-key signatures and single-use nonces protect this unauthenticated endpoint.
// Trust only this fixed, TLS-protected Render backend as the signing-key issuer.
// Its private key is generated automatically in memory on each backend startup.
const PUBLIC_KEY_URL = "https://safelinkoneandonly-sree.onrender.com/.well-known/safelink-store-key";
const collections = new Set(["users","alerts","police_notifications","emergency_calls","locations","complaints","eventContacts","geofenceZones","geofenceEvents","trusted_contacts","checkins","broadcasts"]);
const bytes = (b64: string) => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
async function key(): Promise<CryptoKey> {
  const result = await fetch(PUBLIC_KEY_URL, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(9000) });
  if (!result.ok) throw new Error("Backend public key not available");
  const response = await result.json();
  const publicKey = response.publicKey;
  if (response.algorithm !== "ES256" || typeof publicKey !== "string" || publicKey.length > 300) throw new Error("Invalid signer key");
  return crypto.subtle.importKey("spki", bytes(publicKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
}
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), {status, headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return reply({error:"Method not allowed"},405);
  const timestamp = req.headers.get("x-safelink-timestamp") || "";
  const nonce = req.headers.get("x-safelink-nonce") || "";
  const signature = req.headers.get("x-safelink-signature") || "";
  if (!uuid.test(nonce) || !/^\d{13}$/.test(timestamp) || Math.abs(Date.now()-Number(timestamp)) > 120000 || signature.length > 200) return reply({error:"Unauthorized"},401);
  const raw = await req.text();
  if (raw.length > 75000) return reply({error:"Request too large"},413);
  try {
    const verified = await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},await key(),bytes(signature),new TextEncoder().encode(timestamp+"."+nonce+"."+raw));
    if (!verified) return reply({error:"Unauthorized"},401);
    const url = Deno.env.get("SUPABASE_URL");
    const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !secret) return reply({error:"Database connection unavailable"},503);
    const headers = {"apikey":secret,"Authorization":"Bearer "+secret,"Content-Type":"application/json"};
    // Disallow replay. Unique key enforces single-use nonces even under concurrent requests.
    const reserved = await fetch(url+"/rest/v1/safelink_request_nonces",{method:"POST",headers:{...headers,"Prefer":"return=minimal"},body:JSON.stringify({nonce})});
    if (!reserved.ok) return reply({error:"Duplicate request or storage unavailable"},reserved.status===409?409:503);
    const body = JSON.parse(raw);
    if (body?.op==="list") {
      const documents: unknown[]=[];
      for (let offset=0;offset<100000;offset+=1000) {
        const r=await fetch(url+"/rest/v1/safelink_documents?select=collection,id,body&limit=1000&offset="+offset,{headers,cache:"no-store"});
        if (!r.ok) return reply({error:"Storage read failed"},502);
        const rows=await r.json();
        if (!Array.isArray(rows)) return reply({error:"Storage returned invalid response"},502);
        documents.push(...rows);
        if (rows.length<1000) return reply({documents});
      }
      return reply({error:"Data limit exceeded"},507);
    }
    if (body?.op==="set" && collections.has(body.collection) && typeof body.id==="string" && body.id.length>0 && body.id.length<=128 && body.body && typeof body.body==="object" && !Array.isArray(body.body)) {
      const r=await fetch(url+"/rest/v1/safelink_documents?on_conflict=collection,id",{method:"POST",headers:{...headers,"Prefer":"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({collection:body.collection,id:body.id,body:body.body,updated_at:new Date().toISOString()})});
      if (!r.ok) return reply({error:"Storage write failed"},502);
      return reply({ok:true});
    }
    return reply({error:"Invalid request"},400);
  } catch {
    return reply({error:"Request rejected"},400);
  }
});
