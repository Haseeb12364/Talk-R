import { useAuth } from '@/auth/AuthProvider';
import { acceptDirectChatInvite } from '@/features/chat/data/api';
import { colors } from '@/utils/theme';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

export default function DirectChatInviteRoute() {
  const { token: tokenParam } = useLocalSearchParams<{ token: string | string[] }>();
  const token = Array.isArray(tokenParam) ? tokenParam[0] : tokenParam;
  const { user, loading, signInWithGoogle, signOut } = useAuth();
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');
  const validToken = Boolean(token && /^[a-f0-9]{64}$/i.test(token));

  useEffect(() => {
    if (loading || !user || !validToken || !token) return;
    let active = true;

    acceptDirectChatInvite(token)
      .then((conversationId) => {
        if (active) router.replace({ pathname: '/conversation/[id]', params: { id: conversationId } });
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not accept this chat invitation.');
      });

    return () => { active = false; };
  }, [loading, token, user, validToken]);

  const handleSignIn = async () => {
    if (!token) return;
    setSigningIn(true);
    setError('');
    try {
      await signInWithGoogle(`/invite/${token}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Google sign-in failed. Please try again.');
    } finally {
      setSigningIn(false);
    }
  };

  const busy = loading || Boolean(user && validToken && !error);

  return (
    <View style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.brand}>talk<Text style={styles.brandAccent}>r</Text></Text>
        <Text accessibilityRole="header" style={styles.title}>
          {validToken ? 'You’re invited to chat' : 'Invitation unavailable'}
        </Text>
        <Text style={styles.message}>
          {busy
            ? 'Opening your conversation…'
            : !validToken
              ? 'This invitation link is invalid.'
              : user
                ? error || 'Checking your invitation…'
                : 'Sign in with the Google account that received this email to accept the invitation.'}
        </Text>

        {busy ? <ActivityIndicator color={colors.primary} size="large" style={styles.spinner} /> : null}
        {!busy && validToken && !user ? (
          <Pressable
            accessibilityRole="button"
            disabled={signingIn}
            onPress={() => { void handleSignIn(); }}
            style={({ pressed }) => [styles.button, (pressed || signingIn) && styles.buttonPressed]}
          >
            {signingIn
              ? <ActivityIndicator color={colors.white} />
              : <Text style={styles.buttonText}>Sign in with Google</Text>}
          </Pressable>
        ) : null}
        {!busy && user && error ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => { void signOut(); }}
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.buttonPressed]}
          >
            <Text style={styles.secondaryButtonText}>Sign out to switch account</Text>
          </Pressable>
        ) : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.background },
  card: { width: '100%', maxWidth: 420, alignItems: 'center', padding: 28, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  brand: { color: colors.primaryDark, fontSize: 24, fontWeight: '800', letterSpacing: -1 },
  brandAccent: { color: colors.primary },
  title: { marginTop: 24, color: colors.text, fontSize: 23, fontWeight: '700', textAlign: 'center' },
  message: { marginTop: 10, color: colors.textSecondary, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  spinner: { marginTop: 24 },
  button: { minHeight: 50, width: '100%', marginTop: 24, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryDark },
  buttonPressed: { opacity: 0.8 },
  buttonText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  secondaryButton: { minHeight: 44, marginTop: 16, paddingHorizontal: 16, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  secondaryButtonText: { color: colors.primaryDark, fontSize: 13, fontWeight: '600' },
  error: { marginTop: 16, color: colors.errorDark, fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
