import { useAuth } from '@/auth/AuthProvider';
import { BottomTabBar, type TabName } from '@/components/ui/BottomTabBar';
import { ChatList } from '@/features/chat/components/ChatList';
import { ChatScreenHeader } from '@/features/chat/components/ChatScreenHeader';
import { ConversationSearch } from '@/features/chat/components/ConversationSearch';
import { invitePersonByEmail, listConversations, subscribeToConversationList } from '@/features/chat/data/api';
import type { Conversation } from '@/features/chat/types';
import { requireSupabase } from '@/lib/supabase';
import { colors } from '@/utils/theme';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { SecondaryTabScreen } from './SecondaryTabScreen';

// Same brand treatments as LoginScreen, so both screens read as one app.
const brand = {
  red: colors.primary,
  redSoft: colors.redGlass,
  redBorder: colors.redGlassBorder,
  redLight: colors.primaryLightText,
  purple: colors.primaryDark,
  purpleDeep: colors.primaryDeep,
  purpleLight: colors.primaryLight,
  white: colors.white,
  textMuted: colors.textOnBrand,
  textFaint: colors.textFaint,
  glass: colors.glass,
  glassBorder: colors.glassBorder,
  errorBg: colors.errorGlass,
  errorText: colors.redLight,
  successBg: 'rgba(86, 214, 150, 0.14)',
  successBorder: 'rgba(86, 214, 150, 0.35)',
  successText: '#8CEBB9',
  hairline: 'rgba(255,255,255,0.08)',
};

type Tone = 'success' | 'error';

function getConversationLoadError(cause: unknown) {
  if (cause instanceof Error) return cause.message;
  if (cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string') {
    return cause.message;
  }
  return 'Could not load your conversations.';
}

function getInitials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?';
}

/** Pulsing placeholder rows shown while conversations load. */
function SkeletonList() {
  const [pulse] = useState(() => new Animated.Value(0.45));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View accessibilityLabel="Loading conversations" style={styles.skeletonWrap}>
      {[0, 1, 2, 3, 4].map((row) => (
        <Animated.View key={row} style={[styles.skeletonRow, { opacity: pulse }]}>
          <View style={styles.skeletonAvatar} />
          <View style={styles.skeletonText}>
            <View style={[styles.skeletonLine, { width: `${52 - row * 4}%` }]} />
            <View style={[styles.skeletonLine, styles.skeletonLineThin, { width: `${78 - row * 6}%` }]} />
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

type EmptyStateProps = {
  title: string;
  copy: string;
  actionLabel?: string;
  onAction?: () => void;
};

function EmptyState({ title, copy, actionLabel, onAction }: EmptyStateProps) {
  return (
    <View style={styles.emptyWrap}>
      <View style={styles.emptyBadgeOuter}>
        <View style={styles.emptyBadgeInner}>
          <View style={styles.bubbleShape} />
          <View style={styles.bubbleTail} />
        </View>
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyCopy}>{copy}</Text>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          style={({ pressed }) => [styles.primaryButton, styles.emptyButton, pressed && styles.pressed]}
        >
          <Text style={styles.primaryButtonText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function TabContentTransition({ children }: { children: ReactNode }) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress]);

  return (
    <Animated.View
      style={{
        flex: 1,
        opacity: progress,
        transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

export function ChatScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<TabName>('Chats');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteFocused, setInviteFocused] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteMessage, setInviteMessage] = useState('');
  const [inviteTone, setInviteTone] = useState<Tone>('error');

  // Entrance animation for the invite card (answers the user's tap).
  const [inviteAnim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!inviteOpen) return;
    inviteAnim.setValue(0);
    Animated.timing(inviteAnim, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [inviteOpen, inviteAnim]);

  const refreshConversations = useCallback(async () => {
    try {
      const rows = await listConversations();
      setConversations(rows);
      setError('');
    } catch (cause) {
      setError(getConversationLoadError(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  const onPullRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshConversations();
    setRefreshing(false);
  }, [refreshConversations]);

  useFocusEffect(useCallback(() => {
    void refreshConversations();
    const channel = subscribeToConversationList(() => { void refreshConversations(); });
    return () => { void requireSupabase().removeChannel(channel); };
  }, [refreshConversations]));

  const normalizedQuery = query.trim().toLowerCase();
  const visibleConversations = useMemo(() => {
    if (!normalizedQuery) return conversations;
    return conversations.filter((conversation) =>
      `${conversation.name} ${conversation.peerEmail ?? ''} ${conversation.message}`.toLowerCase().includes(normalizedQuery),
    );
  }, [conversations, normalizedQuery]);

  const displayName = user?.user_metadata.full_name || user?.user_metadata.name || user?.email?.split('@')[0] || 'Talk R user';
  const avatarUrl = typeof user?.user_metadata.avatar_url === 'string'
    ? user.user_metadata.avatar_url
    : typeof user?.user_metadata.picture === 'string' ? user.user_metadata.picture : null;
  const profile = { initials: getInitials(displayName), color: colors.avatarRose, online: false, avatarUrl };

  const openConversation = (conversationId: string) => router.push({
    pathname: '/conversation/[id]',
    params: { id: conversationId },
  });

  const toggleInvite = () => {
    setInviteOpen((open) => !open);
    setInviteMessage('');
  };

  const showInviteMessage = (message: string, tone: Tone) => {
    setInviteTone(tone);
    setInviteMessage(message);
  };

  const sendAppInvite = async () => {
    const email = inviteEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showInviteMessage('Enter a valid email address.', 'error');
      return;
    }
    if (email === user?.email?.toLowerCase()) {
      showInviteMessage('That is your own email address.', 'error');
      return;
    }
    setInviteBusy(true);
    setInviteMessage('');
    try {
      await invitePersonByEmail(email);
      showInviteMessage(`Chat invitation sent to ${email}. They can accept the email link to start your conversation.`, 'success');
      setInviteEmail('');
    } catch (cause) {
      if (cause instanceof Error) showInviteMessage(cause.message, 'error');
      else if (cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string') showInviteMessage(cause.message, 'error');
      else showInviteMessage('Could not send the invitation.', 'error');
    } finally {
      setInviteBusy(false);
    }
  };

  const isSearching = normalizedQuery.length > 0;
  const showList = !loading && !error && visibleConversations.length > 0;
  const showNoConversations = !loading && !error && conversations.length === 0;
  const showNoMatches = !loading && !error && conversations.length > 0 && visibleConversations.length === 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      <View style={styles.screen}>
        {/* Ambient background, matching the login screen */}
        <View pointerEvents="none" style={styles.blobTop} />
        <View pointerEvents="none" style={styles.blobBottom} />
        <View pointerEvents="none" style={styles.blobMid} />
        <View pointerEvents="none" style={styles.ringLarge} />
        <View pointerEvents="none" style={styles.ringSmall} />

        <TabContentTransition key={activeTab}>
          {activeTab === 'Chats' ? (
            <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshControl={(
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => { void onPullRefresh(); }}
                tintColor={brand.white}
                colors={[brand.red]}
                progressBackgroundColor={brand.purpleDeep}
              />
            )}
          >
            <ChatScreenHeader
              profile={profile}
              conversationCount={conversations.length}
              onNewMessage={toggleInvite}
            />

            {inviteOpen && (
              <Animated.View
                style={[
                  styles.inviteCard,
                  {
                    opacity: inviteAnim,
                    transform: [{ translateY: inviteAnim.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }],
                  },
                ]}
              >
                <View style={styles.inviteHeader}>
                  <View style={styles.inviteIcon}>
                    <View style={styles.plusH} />
                    <View style={styles.plusV} />
                  </View>
                  <View style={styles.inviteHeaderText}>
                    <Text style={styles.inviteTitle}>Invite someone to Talk R</Text>
                    <Text style={styles.inviteCopy}>
                      They’ll get an email link. Sign in with that Google email and accept to start chatting.
                    </Text>
                  </View>
                  <Pressable
                    accessibilityLabel="Close invite"
                    accessibilityRole="button"
                    hitSlop={12}
                    onPress={toggleInvite}
                    style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
                  >
                    <View style={[styles.closeBar, { transform: [{ rotate: '45deg' }] }]} />
                    <View style={[styles.closeBar, { transform: [{ rotate: '-45deg' }] }]} />
                  </Pressable>
                </View>

                <View style={styles.inviteRow}>
                  <TextInput
                    accessibilityLabel="Email address to invite to Talk R"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    onBlur={() => setInviteFocused(false)}
                    onChangeText={setInviteEmail}
                    onFocus={() => setInviteFocused(true)}
                    onSubmitEditing={() => { void sendAppInvite(); }}
                    placeholder="name@example.com"
                    placeholderTextColor={brand.textFaint}
                    returnKeyType="send"
                    selectionColor={brand.red}
                    style={[styles.inviteInput, inviteFocused && styles.inviteInputFocused]}
                    value={inviteEmail}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={inviteBusy}
                    onPress={() => { void sendAppInvite(); }}
                    style={({ pressed }) => [styles.primaryButton, inviteBusy && styles.disabled, pressed && styles.pressed]}
                  >
                    {inviteBusy
                      ? <ActivityIndicator size="small" color={brand.white} />
                      : <Text style={styles.primaryButtonText}>Send invite</Text>}
                  </Pressable>
                </View>

                {inviteMessage ? (
                  <View style={[styles.feedback, inviteTone === 'success' ? styles.feedbackSuccess : styles.feedbackError]}>
                    <Text
                      accessibilityRole="alert"
                      style={[styles.feedbackText, { color: inviteTone === 'success' ? brand.successText : brand.errorText }]}
                    >
                      {inviteMessage}
                    </Text>
                  </View>
                ) : null}
              </Animated.View>
            )}

            <ConversationSearch value={query} onChangeText={setQuery} />

            {isSearching && !loading && !error ? (
              <Text style={styles.resultsLabel}>
                {visibleConversations.length === 1 ? '1 result' : `${visibleConversations.length} results`}
              </Text>
            ) : null}

            {loading ? <SkeletonList /> : null}

            {error ? (
              <View style={styles.errorCard}>
                <Text accessibilityRole="alert" style={styles.errorTitle}>Couldn’t load conversations</Text>
                <Text style={styles.errorCopy}>{error}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => { setLoading(true); void refreshConversations(); }}
                  style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
                >
                  <Text style={styles.retryText}>Try again</Text>
                </Pressable>
              </View>
            ) : null}

            {showList ? (
              <View style={styles.listWrap}>
                <ChatList conversations={visibleConversations} onOpenConversation={(conversation) => openConversation(conversation.id)} />
              </View>
            ) : null}

            {showNoConversations ? (
              <EmptyState
                title="No conversations yet"
                copy="Invite a friend or teammate by email and your first chat will show up here."
                actionLabel="Invite someone"
                onAction={() => { setInviteOpen(true); setInviteMessage(''); }}
              />
            ) : null}

            {showNoMatches ? (
              <EmptyState
                title="No matches"
                copy={`Nothing found for “${query.trim()}”. Check the spelling or try a different name.`}
              />
            ) : null}
            </ScrollView>
          ) : (
            <SecondaryTabScreen tab={activeTab} onOpenConversation={openConversation} />
          )}
        </TabContentTransition>

        <View style={styles.tabBarWrap}>
          <BottomTabBar activeTab={activeTab} onTabChange={setActiveTab} bottomInset={insets.bottom} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: brand.purple },
  screen: { flex: 1, backgroundColor: brand.purple, overflow: 'hidden' },

  // Background (same shapes as LoginScreen, plus a soft mid glow for depth)
  blobTop: { position: 'absolute', top: -100, right: -90, width: 290, height: 290, borderRadius: 145, backgroundColor: brand.purpleLight, opacity: 0.55 },
  blobBottom: { position: 'absolute', bottom: -120, left: -100, width: 300, height: 300, borderRadius: 150, backgroundColor: brand.red, opacity: 0.2 },
  blobMid: { position: 'absolute', top: 260, right: -150, width: 260, height: 260, borderRadius: 130, backgroundColor: brand.purpleDeep, opacity: 0.5 },
  ringLarge: { position: 'absolute', top: 120, left: -140, width: 280, height: 280, borderRadius: 140, borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)' },
  ringSmall: { position: 'absolute', bottom: 170, right: -60, width: 150, height: 150, borderRadius: 75, borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)' },

  scrollContent: { paddingBottom: 28 },
  listWrap: { marginTop: 4 },
  resultsLabel: { color: brand.textFaint, fontSize: 12, fontWeight: '600', letterSpacing: 0.2, marginHorizontal: 26, marginBottom: 6 },
  tabBarWrap: { backgroundColor: colors.background },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.6 },

  // Invite card: layered glass surface
  inviteCard: {
    marginHorizontal: 20, marginTop: 4, marginBottom: 18, padding: 18, borderRadius: 22,
    backgroundColor: brand.glass, borderWidth: 1, borderColor: brand.glassBorder,
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 8,
  },
  inviteHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  inviteHeaderText: { flex: 1 },
  inviteIcon: {
    width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    backgroundColor: brand.redSoft, borderWidth: 1, borderColor: brand.redBorder,
  },
  plusH: { position: 'absolute', width: 16, height: 2.5, borderRadius: 2, backgroundColor: brand.redLight },
  plusV: { position: 'absolute', width: 2.5, height: 16, borderRadius: 2, backgroundColor: brand.redLight },
  inviteTitle: { color: brand.white, fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  inviteCopy: { color: brand.textMuted, fontSize: 12.5, lineHeight: 18, marginTop: 4 },
  closeButton: {
    width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  closeBar: { position: 'absolute', width: 12, height: 1.8, borderRadius: 1, backgroundColor: brand.textMuted },
  inviteRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  inviteInput: {
    flex: 1, minHeight: 48, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1,
    borderColor: brand.glassBorder, backgroundColor: 'rgba(0,0,0,0.18)', color: brand.white, fontSize: 14,
  },
  inviteInputFocused: { borderColor: brand.red, backgroundColor: 'rgba(0,0,0,0.26)' },

  // Shared primary button
  primaryButton: {
    minHeight: 48, paddingHorizontal: 18, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: brand.red,
    shadowColor: brand.red, shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 7 }, elevation: 6,
  },
  primaryButtonText: { color: brand.white, fontSize: 13, fontWeight: '700', letterSpacing: 0.2 },

  // Invite feedback
  feedback: { marginTop: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
  feedbackSuccess: { backgroundColor: brand.successBg, borderColor: brand.successBorder },
  feedbackError: { backgroundColor: brand.errorBg, borderColor: colors.error },
  feedbackText: { fontSize: 12.5, lineHeight: 18 },

  // Loading skeleton
  skeletonWrap: { marginTop: 10, paddingHorizontal: 22, gap: 6 },
  skeletonRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 18,
    backgroundColor: brand.glass, borderWidth: 1, borderColor: brand.hairline,
  },
  skeletonAvatar: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(255,255,255,0.12)' },
  skeletonText: { flex: 1, gap: 9 },
  skeletonLine: { height: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.14)' },
  skeletonLineThin: { height: 10, backgroundColor: 'rgba(255,255,255,0.09)' },

  // Empty states
  emptyWrap: { alignItems: 'center', marginTop: 48, paddingHorizontal: 40 },
  emptyBadgeOuter: {
    width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center',
    backgroundColor: brand.redSoft, borderWidth: 1, borderColor: brand.redBorder,
  },
  emptyBadgeInner: {
    width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center',
    backgroundColor: brand.glass, borderWidth: 1, borderColor: brand.glassBorder,
  },
  bubbleShape: { width: 28, height: 22, borderRadius: 9, backgroundColor: brand.redLight },
  bubbleTail: {
    position: 'absolute', bottom: 18, left: 20, width: 8, height: 8, backgroundColor: brand.redLight,
    transform: [{ rotate: '45deg' }], borderBottomLeftRadius: 2,
  },
  emptyTitle: { color: brand.white, fontSize: 18, fontWeight: '700', letterSpacing: -0.2, marginTop: 20 },
  emptyCopy: { color: brand.textMuted, fontSize: 13.5, lineHeight: 20, textAlign: 'center', marginTop: 8 },
  emptyButton: { marginTop: 22, minWidth: 170 },

  // Error card
  errorCard: {
    marginHorizontal: 22, marginTop: 16, padding: 18, borderRadius: 18, alignItems: 'center',
    backgroundColor: brand.errorBg, borderWidth: 1, borderColor: colors.error,
  },
  errorTitle: { color: brand.white, fontSize: 15, fontWeight: '700' },
  errorCopy: { color: brand.errorText, fontSize: 12.5, lineHeight: 18, textAlign: 'center', marginTop: 6 },
  retryButton: {
    marginTop: 14, paddingHorizontal: 20, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: brand.glassBorder,
  },
  retryText: { color: brand.white, fontSize: 13, fontWeight: '600' },
});