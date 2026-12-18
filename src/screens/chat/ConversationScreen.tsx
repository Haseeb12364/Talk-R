import { useAuth } from '@/auth/AuthProvider';
import { ConversationHeader } from '@/features/chat/components/ConversationHeader';
import { MessageComposer } from '@/features/chat/components/MessageComposer';
import { MessageList } from '@/features/chat/components/MessageList';
import { listConversations, listMessages, parseRealtimeMessage, sendMessage, subscribeToMessages } from '@/features/chat/data/api';
import type { ChatMessage, Conversation } from '@/features/chat/types';
import { requireSupabase } from '@/lib/supabase';
import { colors } from '@/utils/theme';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

type ConversationScreenProps = {
  conversationId: string;
  onBack: () => void;
};

/** Pulsing placeholder bubbles shown while the conversation loads. */
function MessageSkeleton() {
  const pulse = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const rows: { mine: boolean; width: `${number}%` }[] = [
    { mine: false, width: '58%' },
    { mine: false, width: '42%' },
    { mine: true, width: '50%' },
    { mine: false, width: '66%' },
    { mine: true, width: '36%' },
  ];

  return (
    <Animated.View accessibilityLabel="Loading conversation" style={[styles.skeleton, { opacity: pulse }]}>
      {rows.map((row, index) => (
        <View key={index} style={[styles.skeletonRow, row.mine && styles.skeletonRowMine]}>
          <View style={[styles.skeletonBubble, row.mine ? styles.skeletonBubbleMine : styles.skeletonBubbleTheirs, { width: row.width }]} />
        </View>
      ))}
    </Animated.View>
  );
}

export function ConversationScreen({ conversationId, onBack }: ConversationScreenProps) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const addMessage = useCallback((message: ChatMessage) => {
    setMessages((current) => current.some((item) => item.id === message.id)
      ? current
      : [...current, message].sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '')));
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const client = requireSupabase();

    Promise.all([
      listConversations(),
      listMessages(conversationId, user.id),
    ]).then(([conversations, initialMessages]) => {
      if (!active) return;
      setConversation(conversations.find((item) => item.id === conversationId) ?? null);
      setMessages(initialMessages);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load this conversation.');
    }).finally(() => {
      if (active) setLoading(false);
    });

    const channel = subscribeToMessages(conversationId, (row) => {
      if (active) addMessage(parseRealtimeMessage(row, user.id));
    });

    return () => {
      active = false;
      void client.removeChannel(channel);
    };
  }, [addMessage, conversationId, user]);

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || !user || sending) return;
    setSending(true);
    setError('');
    try {
      const sent = await sendMessage(conversationId, user.id, text);
      addMessage(sent);
      setDraft('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Message could not be sent.');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.loadingBar}>
          <View style={styles.loadingAvatar} />
          <View style={styles.loadingTitle} />
        </View>
        <MessageSkeleton />
      </SafeAreaView>
    );
  }

  if (!conversation) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
        <View style={styles.notFound}>
          <View style={styles.notFoundBadgeOuter}>
            <View style={styles.notFoundBadgeInner}>
              <View style={styles.notFoundBubble} />
              <View style={styles.notFoundSlash} />
            </View>
          </View>
          <Text style={styles.notFoundTitle}>Conversation unavailable</Text>
          <Text style={styles.notFoundCopy}>{error || 'This chat could not be found. It may have been removed.'}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={onBack}
            style={({ pressed }) => [styles.backToChatsButton, pressed && styles.pressed]}
          >
            <Text style={styles.backToChatsText}>Back to chats</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        <ConversationHeader conversation={conversation} onBack={onBack} />
        {error ? (
          <View style={styles.errorBanner}>
            <View style={styles.errorDot} />
            <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
            <Pressable
              accessibilityLabel="Dismiss error"
              accessibilityRole="button"
              hitSlop={12}
              onPress={() => setError('')}
              style={({ pressed }) => [styles.errorClose, pressed && styles.pressed]}
            >
              <View style={[styles.closeBar, { transform: [{ rotate: '45deg' }] }]} />
              <View style={[styles.closeBar, { transform: [{ rotate: '-45deg' }] }]} />
            </Pressable>
          </View>
        ) : null}
        <MessageList messages={messages} />
        <View style={[styles.composerDock, { paddingBottom: Math.max(8, insets.bottom) }]}>
          <MessageComposer value={draft} onChangeText={setDraft} onSend={() => { void handleSend(); }} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  screen: { flex: 1, backgroundColor: colors.background },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },

  // Composer dock: lifted off the message list with a hairline and soft shadow
  composerDock: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(0,0,0,0.08)',
    paddingTop: 6,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  },

  // Loading skeleton
  loadingBar: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14,
    backgroundColor: colors.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(0,0,0,0.08)',
  },
  loadingAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.08)' },
  loadingTitle: { width: 130, height: 14, borderRadius: 7, backgroundColor: 'rgba(0,0,0,0.08)' },
  skeleton: { flex: 1, paddingHorizontal: 16, paddingTop: 24, gap: 12 },
  skeletonRow: { flexDirection: 'row', justifyContent: 'flex-start' },
  skeletonRowMine: { justifyContent: 'flex-end' },
  skeletonBubble: { height: 42, borderRadius: 18 },
  skeletonBubbleTheirs: { backgroundColor: 'rgba(0,0,0,0.07)', borderBottomLeftRadius: 6 },
  skeletonBubbleMine: { backgroundColor: colors.primaryDark, opacity: 0.35, borderBottomRightRadius: 6 },

  // Error banner (dismissible)
  errorBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 12, marginTop: 8,
    paddingLeft: 14, paddingRight: 8, paddingVertical: 10, borderRadius: 14,
    backgroundColor: colors.errorSurface,
  },
  errorDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.errorDark },
  errorText: { flex: 1, color: colors.errorDark, fontSize: 12.5, lineHeight: 18, fontWeight: '500' },
  errorClose: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  closeBar: { position: 'absolute', width: 12, height: 1.8, borderRadius: 1, backgroundColor: colors.errorDark },

  // Not found
  notFound: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 36, backgroundColor: colors.background },
  notFoundBadgeOuter: {
    width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.04)',
  },
  notFoundBadgeInner: {
    width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface,
    shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4,
  },
  notFoundBubble: { width: 28, height: 22, borderRadius: 9, backgroundColor: colors.primaryDark, opacity: 0.85 },
  notFoundSlash: {
    position: 'absolute', width: 36, height: 2.5, borderRadius: 2, backgroundColor: colors.errorDark,
    transform: [{ rotate: '-45deg' }],
  },
  notFoundTitle: { color: colors.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3, marginTop: 22, marginBottom: 8 },
  notFoundCopy: { color: colors.textSecondary, fontSize: 14, lineHeight: 21, marginBottom: 24, textAlign: 'center' },
  backToChatsButton: {
    backgroundColor: colors.primaryDark, minHeight: 48, paddingHorizontal: 26, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.primaryDark, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 7 }, elevation: 6,
  },
  backToChatsText: { color: colors.white, fontSize: 13, fontWeight: '700', letterSpacing: 0.2 },
});