// Supabase Edge Function: send-sms
// Supports Semaphore (Philippines) and Twilio SMS APIs.
// Deploy with:
//   supabase functions deploy send-sms
// Set secrets in Supabase Dashboard or CLI:
//   supabase secrets set SMS_PROVIDER=semaphore SEMAPHORE_API_KEY=your_key
//   (or SMS_PROVIDER=twilio TWILIO_ACCOUNT_SID=... TWILIO_AUTH_TOKEN=... TWILIO_FROM_NUMBER=...)

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function normalizePhPhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+63')) return digits;
  if (digits.startsWith('63') && digits.length >= 12) return '+' + digits;
  if (digits.startsWith('09') && digits.length === 11) return '+63' + digits.slice(1);
  return digits;
}

serve(async req => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { to, message, type } = await req.json();
    if (!to || !message) {
      return new Response(
        JSON.stringify({ error: 'Missing "to" or "message"' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const phone = normalizePhPhone(String(to));
    const provider = (Deno.env.get('SMS_PROVIDER') || 'semaphore').toLowerCase();

    if (provider === 'semaphore') {
      const apiKey = Deno.env.get('SEMAPHORE_API_KEY');
      const senderName = Deno.env.get('SEMAPHORE_SENDER_NAME') || 'BidPH';
      if (!apiKey) {
        return new Response(
          JSON.stringify({ error: 'SEMAPHORE_API_KEY not configured' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      const body = new URLSearchParams({
        apikey: apiKey,
        number: phone,
        message: String(message),
        sendername: senderName,
      });
      const res = await fetch('https://api.semaphore.co/api/v4/messages', {
        method: 'POST',
        body,
      });
      const data = await res.json();
      if (!res.ok) {
        return new Response(
          JSON.stringify({ error: 'Semaphore SMS failed', details: data }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ ok: true, provider: 'semaphore', type: type || 'alert', data }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (provider === 'twilio') {
      const sid = Deno.env.get('TWILIO_ACCOUNT_SID');
      const token = Deno.env.get('TWILIO_AUTH_TOKEN');
      const from = Deno.env.get('TWILIO_FROM_NUMBER');
      if (!sid || !token || !from) {
        return new Response(
          JSON.stringify({ error: 'Twilio secrets not configured' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      const body = new URLSearchParams({
        To: phone,
        From: from,
        Body: String(message),
      });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: 'Basic ' + btoa(`${sid}:${token}`),
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body,
        }
      );
      const data = await res.json();
      if (!res.ok) {
        return new Response(
          JSON.stringify({ error: 'Twilio SMS failed', details: data }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ ok: true, provider: 'twilio', type: type || 'alert', sid: data.sid }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ error: `Unsupported SMS_PROVIDER: ${provider}` }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'SMS error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
