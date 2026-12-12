// Retired new-sales endpoint. New catalogue checkout lives in the shared server commerce module.
const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Content-Type': 'application/json' };
Deno.serve((request) => request.method === 'OPTIONS' ? new Response(null, { headers }) : new Response(JSON.stringify({ error: 'This catalogue has been retired. Open the current pricing page. No payment has been taken.' }), { status: 410, headers }));
