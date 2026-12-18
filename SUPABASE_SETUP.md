# Enable real Google users and live chat

The app now uses Supabase Auth and Postgres Realtime. Each person must sign in at least once before they can be found in Talk R. Search people by their Google account email or display name. Users can also create workspaces, chat with workspace members, and invite people by email.

## 1. Create the database schema

Create a Supabase project, open **SQL Editor**, paste all of `supabase/schema.sql`, and run it. Re-run the complete file after app database changes. The schema creates profiles from Google sign-ins, direct conversations, expiring chat invitations, messages, access policies, and the realtime publication.

## 2. Configure email invitations

Email invitations use two separate Supabase Edge Functions: `invite-person` sends a direct-chat invitation from the plus button on Chats, while `invite-workspace-member` invites someone into a specific workspace from People. The chat invitation link opens Talk R; the recipient must sign in with the invited Google email and accept it to create the direct conversation. Chat invitations expire after seven days. Create a [Resend](https://resend.com/) account, verify a sending domain, and create an API key. In the Supabase Dashboard, open **Edge Functions → Secrets** and add:

```text
RESEND_API_KEY=<your Resend API key>
WORKSPACE_INVITE_FROM=Talk R <invites@your-verified-domain.com>
```

Deploy the function from the project folder:

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase functions deploy invite-person
npx supabase functions deploy invite-workspace-member
```

Workspace invite emails tell the recipient to sign in to Talk R with the invited Google account and accept under **People → Invitations**. The person appears in that workspace member list after accepting. Workspace invitations expire after seven days.

The schema uses `SECURITY DEFINER` database functions for workspace operations. If workspace creation fails with a database permission error, re-run the current `supabase/schema.sql` in the Supabase SQL Editor so the function/table grants are applied.

If the app reports `PGRST202` or says `public.get_my_workspaces()` was not found, the connected Supabase database has not received the workspace functions from this schema. Run the complete `supabase/schema.sql` in **Supabase Dashboard → SQL Editor**, wait briefly for the schema cache to refresh, then leave and reopen the People tab. The script sends a PostgREST schema reload notification at the end.

## 3. Configure Google sign-in

In Google Cloud Console, create an OAuth client with type **Web application**. In Supabase, open **Authentication → Sign In / Providers → Google**, enable the provider, and enter that OAuth client ID and secret. Copy the callback URL shown by Supabase into the OAuth client's **Authorized redirect URIs**.

In **Supabase → Authentication → URL Configuration**, add this redirect URL:

```text
talkr://auth/callback
```

Keep the Google client secret in Supabase only. Do not put it in the app or an `EXPO_PUBLIC_` variable.

## 4. Add the app's public Supabase settings

Copy `.env.example` to `.env.local`. Replace the values with the **Project URL** and **Publishable key** from the Supabase project's Connect/API settings. The publishable key is intended for client apps; never use a `service_role` or secret key in the app.

For EAS builds, add both variables to the EAS **preview** environment (the current internal APK profile uses that environment). These are public client settings, so they can use plain-text visibility. Keep the Google OAuth client secret only in Supabase.

Restart Expo after changing `.env.local`:

```bash
npx expo start --clear
```

Google OAuth and secure session storage require a development or release build, not Expo Go. Rebuild and install the Android app after adding the configuration.

## How people use Talk R

Use the plus button on **Chats** to email a general Talk R invitation. That invite is separate from workspaces; once the recipient signs in with Google, search for them in **People** and start a direct chat. To add someone to a workspace, use that workspace's **Invite by email** button in **People**; the recipient must accept under **Invitations**. Messages are saved in Supabase and delivered to signed-in members through Realtime.
