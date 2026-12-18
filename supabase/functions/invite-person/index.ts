import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character);
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });

  const authorization = request.headers.get('Authorization');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  const fromEmail = Deno.env.get('WORKSPACE_INVITE_FROM');

  if (!authorization) return json(401, { error: 'Sign in before sending an invitation.' });
  if (!supabaseUrl || !anonKey) return json(500, { error: 'The Supabase Edge Function is not configured.' });
  if (!resendApiKey || !fromEmail) return json(503, { error: 'Email invitations are not configured yet.' });

  let payload: { email?: string };
  try {
    payload = await request.json();
  } catch {
    return json(400, { error: 'Invalid request body.' });
  }

  const email = payload.email?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json(400, { error: 'Enter a valid email address.' });
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authorization } },
  });
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return json(401, { error: 'Your session expired. Sign in again.' });

  const { data: inviteRows, error: inviteError } = await supabase.rpc('create_chat_invite', {
    invite_email: email,
  });
  if (inviteError) return json(400, { error: inviteError.message });
  const invite = inviteRows?.[0] as { invite_id: string; invite_token: string; inviter_name: string } | undefined;
  if (!invite) return json(500, { error: 'Could not create the chat invitation.' });

  const inviterName = invite.inviter_name;
  const escapedInviter = escapeHtml(inviterName);
  const escapedEmail = escapeHtml(email);
  const inviteLink = `talkr://invite/${encodeURIComponent(invite.invite_token)}`;
  const escapedInviteLink = escapeHtml(inviteLink);
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [email],
      subject: `${inviterName} invited you to Talk R`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:32px auto;color:#203047"><h1 style="color:#1e4f82">You’re invited to chat on Talk R</h1><p><strong>${escapedInviter}</strong> invited you to start a conversation.</p><p>Open Talk R and sign in with Google using <strong>${escapedEmail}</strong>, the email address this invitation was sent to.</p><p><a href="${escapedInviteLink}" style="display:inline-block;padding:14px 22px;background:#3478c8;color:#fff;text-decoration:none;border-radius:10px;font-weight:bold">Accept invitation</a></p><p style="color:#657388">This invitation expires in 7 days.</p></div>`,
    }),
  });

  if (!response.ok) {
    const details = await response.text();
    console.error('Talk R invitation email failed:', details);
    return json(502, { error: 'The invitation email could not be sent. Check the Resend sender configuration and try again.' });
  }

  return json(200, { sent: true });
});
