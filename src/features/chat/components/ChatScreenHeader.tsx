import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '@/components/ui/Avatar';
import { colors } from '@/utils/theme';
import type { Conversation } from '@/features/chat/types';

type ChatScreenHeaderProps = {
  profile: Pick<Conversation, 'initials' | 'color' | 'online' | 'avatarUrl'>;
  conversationCount: number;
  onNewMessage: () => void;
};

export function ChatScreenHeader({ profile, conversationCount, onNewMessage }: ChatScreenHeaderProps) {
  return (
    <>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Your profile" style={styles.profileButton}>
          <Avatar person={profile} size={42} />
        </Pressable>
        <View style={styles.brandLockup}>
          <Text style={styles.brand}>talk<Text style={styles.brandAccent}>r</Text></Text>
          <View style={styles.brandDot} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Invite someone by email" onPress={onNewMessage} style={styles.composeButton}>
          <Text style={styles.composePlus}>＋</Text>
        </Pressable>
      </View>

      <View style={styles.headingRow}>
        <View>
          <Text style={styles.eyebrow}>YOUR PEOPLE, RIGHT HERE</Text>
          <Text style={styles.heading}>Messages<Text style={styles.headingPeriod}>.</Text></Text>
        </View>
        {conversationCount > 0 && <View style={styles.inboxCount}><Text style={styles.inboxCountText}>{conversationCount}</Text></View>}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  topBar: { height: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24 },
  profileButton: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  brandLockup: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  brand: { color: colors.white, fontSize: 24, letterSpacing: -1.3, fontWeight: '800' },
  brandAccent: { color: colors.primaryLightText },
  brandDot: { width: 5, height: 5, marginTop: 5, borderRadius: 3, backgroundColor: colors.coral },
  composeButton: { width: 42, height: 42, backgroundColor: colors.white, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  composePlus: { color: colors.primary, fontSize: 26, lineHeight: 29, fontWeight: '400' },
  headingRow: { paddingHorizontal: 26, paddingTop: 22, paddingBottom: 19, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  eyebrow: { color: colors.textOnBrand, fontSize: 9, fontWeight: '700', letterSpacing: 2.1, marginBottom: 8 },
  heading: { color: colors.white, fontSize: 38, fontWeight: '700', letterSpacing: -1.5, lineHeight: 43 },
  headingPeriod: { color: colors.primaryLightText },
  inboxCount: { backgroundColor: colors.primary, height: 29, minWidth: 35, paddingHorizontal: 9, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 5 },
  inboxCountText: { color: colors.white, fontSize: 12, fontWeight: '700' },
});
