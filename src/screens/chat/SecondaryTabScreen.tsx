import { useAuth } from '@/auth/AuthProvider';
import { Avatar } from '@/components/ui/Avatar';
import type { TabName } from '@/components/ui/BottomTabBar';
import { acceptWorkspaceInvite, createWorkspace, listWorkspaceInvites, listWorkspaceMembers, listWorkspaces, openDirectConversation, searchUsers, sendWorkspaceInvite } from '@/features/chat/data/api';
import type { ChatUser, Workspace, WorkspaceInvite, WorkspaceMember } from '@/features/chat/types';
import { colors } from '@/utils/theme';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

type SecondaryTabScreenProps = {
  tab: Exclude<TabName, 'Chats'>;
  onOpenConversation: (conversationId: string) => void;
};

type Tone = 'success' | 'error';

// Same brand treatments as ChatScreen and LoginScreen, since this screen sits on the same purple canvas.
const brand = {
  red: colors.primary,
  redSoft: colors.redGlass,
  redBorder: colors.redGlassBorder,
  redLight: colors.primaryLightText,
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
  field: 'rgba(0,0,0,0.18)',
};

function getInitials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?';
}

function getErrorMessage(cause: unknown, fallback: string) {
  if (cause instanceof Error && cause.message) return cause.message;
  if (cause && typeof cause === 'object') {
    const details = cause as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown };
    const message = [details.message, details.details, details.hint, details.code]
      .filter((part): part is string => typeof part === 'string' && part.length > 0)
      .join(' ');
    if (message) return message;
  }
  return fallback;
}

function SectionHeader({ title, count }: { title: string; count?: number }) {
  return (
    <View style={styles.sectionHeader}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      {typeof count === 'number' && count > 0 ? (
        <View style={styles.countPill}><Text style={styles.countText}>{count}</Text></View>
      ) : null}
    </View>
  );
}

function Notice({ message, tone }: { message: string; tone: Tone }) {
  return (
    <View style={[styles.notice, tone === 'success' ? styles.noticeSuccess : styles.noticeError]}>
      <Text accessibilityRole="alert" style={[styles.noticeText, { color: tone === 'success' ? brand.successText : brand.errorText }]}>
        {message}
      </Text>
    </View>
  );
}

export function SecondaryTabScreen({ tab, onOpenConversation }: SecondaryTabScreenProps) {
  const { user, signOut } = useAuth();
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [openingUserId, setOpeningUserId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [signOutError, setSignOutError] = useState('');
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspacesLoaded, setWorkspacesLoaded] = useState(false);
  const [membersByWorkspace, setMembersByWorkspace] = useState<Record<string, WorkspaceMember[]>>({});
  const [invites, setInvites] = useState<WorkspaceInvite[]>([]);
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [nameFocused, setNameFocused] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitingWorkspaceId, setInvitingWorkspaceId] = useState<string | null>(null);
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [acceptingInviteId, setAcceptingInviteId] = useState<string | null>(null);
  const [workspaceMessage, setWorkspaceMessage] = useState('');
  const [workspaceTone, setWorkspaceTone] = useState<Tone>('error');

  const showWorkspaceMessage = (message: string, tone: Tone) => {
    setWorkspaceTone(tone);
    setWorkspaceMessage(message);
  };

  useEffect(() => {
    if (tab !== 'People') return;
    let active = true;
    Promise.all([listWorkspaces(), listWorkspaceInvites()])
      .then(async ([workspaceRows, inviteRows]) => {
        const memberRows = await Promise.all(workspaceRows.map(async (workspace) => [workspace.id, await listWorkspaceMembers(workspace.id)] as const));
        if (!active) return;
        setWorkspaces(workspaceRows);
        setInvites(inviteRows);
        setMembersByWorkspace(Object.fromEntries(memberRows));
      })
      .catch((cause: unknown) => {
        if (active) showWorkspaceMessage(getErrorMessage(cause, 'Could not load workspaces.'), 'error');
      })
      .finally(() => { if (active) setWorkspacesLoaded(true); });
    return () => { active = false; };
  }, [tab]);

  useEffect(() => {
    if (tab !== 'People' || query.trim().length < 2) return;

    let active = true;
    const timeout = setTimeout(() => {
      searchUsers(query)
        .then((results) => { if (active) setUsers(results); })
        .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not search for users.'); })
        .finally(() => { if (active) setLoading(false); });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [query, tab]);

  const title = tab === 'Calls' ? 'Calls' : tab === 'People' ? 'People' : 'Settings';
  const subtitle = tab === 'Calls'
    ? 'Stay close, wherever you are.'
    : tab === 'People'
      ? 'Search for someone by name or Gmail address.'
      : 'Make Talk R work for you.';

  const handleOpenUser = async (person: ChatUser) => {
    setOpeningUserId(person.userId);
    setError('');
    try {
      const conversationId = await openDirectConversation(person.userId);
      onOpenConversation(conversationId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not open this conversation.');
    } finally {
      setOpeningUserId(null);
    }
  };

  const handleSearchChange = (value: string) => {
    setQuery(value);
    setUsers([]);
    setError('');
    setLoading(value.trim().length >= 2);
  };

  const handleCreateWorkspace = async () => {
    setWorkspaceBusy(true);
    setWorkspaceMessage('');
    try {
      const workspace = await createWorkspace(newWorkspaceName);
      setWorkspaces((current) => [workspace, ...current]);
      setMembersByWorkspace((current) => ({ ...current, [workspace.id]: [] }));
      setNewWorkspaceName('');
      onOpenConversation(workspace.conversationId);
    } catch (cause) {
      showWorkspaceMessage(getErrorMessage(cause, 'Could not create the workspace.'), 'error');
    } finally {
      setWorkspaceBusy(false);
    }
  };

  const handleSendWorkspaceInvite = async () => {
    if (!invitingWorkspaceId) return;
    setWorkspaceBusy(true);
    setWorkspaceMessage('');
    try {
      await sendWorkspaceInvite(invitingWorkspaceId, inviteEmail);
      showWorkspaceMessage(`Invitation sent to ${inviteEmail.trim()}.`, 'success');
      setInviteEmail('');
      setInvitingWorkspaceId(null);
    } catch (cause) {
      showWorkspaceMessage(getErrorMessage(cause, 'Could not send the invitation.'), 'error');
    } finally {
      setWorkspaceBusy(false);
    }
  };

  const handleAcceptInvite = async (invite: WorkspaceInvite) => {
    setAcceptingInviteId(invite.id);
    setWorkspaceMessage('');
    try {
      const accepted = await acceptWorkspaceInvite(invite.id);
      setInvites((current) => current.filter((item) => item.id !== invite.id));
      const [workspaceRows, inviteRows] = await Promise.all([listWorkspaces(), listWorkspaceInvites()]);
      const memberRows = await Promise.all(workspaceRows.map(async (workspace) => [workspace.id, await listWorkspaceMembers(workspace.id)] as const));
      setWorkspaces(workspaceRows);
      setInvites(inviteRows);
      setMembersByWorkspace(Object.fromEntries(memberRows));
      onOpenConversation(accepted.conversationId);
    } catch (cause) {
      showWorkspaceMessage(getErrorMessage(cause, 'Could not accept this invitation.'), 'error');
    } finally {
      setAcceptingInviteId(null);
    }
  };

  const displayName = user?.user_metadata.full_name || user?.user_metadata.name || user?.email?.split('@')[0] || 'Talk R user';
  const avatarUrl = typeof user?.user_metadata.avatar_url === 'string'
    ? user.user_metadata.avatar_url
    : typeof user?.user_metadata.picture === 'string' ? user.user_metadata.picture : undefined;

  const createDisabled = workspaceBusy || newWorkspaceName.trim().length < 2;
  const inviteDisabled = workspaceBusy || !inviteEmail.trim();

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>{title}<Text style={styles.period}>.</Text></Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>

      {tab === 'People' && (
        <View style={styles.peopleSection}>
          <SectionHeader title="Workspaces" count={workspaces.length} />

          <View style={styles.createWorkspaceRow}>
            <TextInput
              accessibilityLabel="Workspace name"
              maxLength={60}
              onBlur={() => setNameFocused(false)}
              onChangeText={setNewWorkspaceName}
              onFocus={() => setNameFocused(true)}
              placeholder="Name a new workspace"
              placeholderTextColor={brand.textFaint}
              selectionColor={brand.red}
              style={[styles.field, nameFocused && styles.fieldFocused]}
              value={newWorkspaceName}
            />
            <Pressable
              accessibilityRole="button"
              disabled={createDisabled}
              onPress={() => { void handleCreateWorkspace(); }}
              style={({ pressed }) => [styles.primaryButton, createDisabled && styles.disabled, pressed && styles.pressed]}
            >
              {workspaceBusy
                ? <ActivityIndicator size="small" color={brand.white} />
                : <Text style={styles.primaryButtonText}>Create</Text>}
            </Pressable>
          </View>

          {!workspacesLoaded ? (
            <View style={styles.inlineLoading}><ActivityIndicator size="small" color={brand.white} /></View>
          ) : null}

          {workspacesLoaded && workspaces.length === 0 ? (
            <View style={styles.softEmpty}>
              <Text style={styles.softEmptyTitle}>No workspaces yet</Text>
              <Text style={styles.softEmptyCopy}>Create one above to start a shared space for your team.</Text>
            </View>
          ) : null}

          {workspaces.map((workspace) => {
            const members = membersByWorkspace[workspace.id] ?? [];
            const inviting = invitingWorkspaceId === workspace.id;
            return (
              <View key={workspace.id} style={styles.workspaceCard}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${workspace.name}`}
                  onPress={() => onOpenConversation(workspace.conversationId)}
                  style={({ pressed }) => [styles.workspaceMain, pressed && styles.pressed]}
                >
                  <View style={styles.workspaceIcon}>
                    <Text style={styles.workspaceIconText}>{getInitials(workspace.name).slice(0, 1)}</Text>
                  </View>
                  <View style={styles.personInfo}>
                    <Text numberOfLines={1} style={styles.personName}>{workspace.name}</Text>
                    <Text style={styles.personStatus}>{workspace.memberCount} {workspace.memberCount === 1 ? 'member' : 'members'}</Text>
                  </View>
                  <Text style={styles.chevron}>›</Text>
                </Pressable>

                {members.length > 0 && (
                  <View style={styles.memberList}>
                    {members.map((member) => (
                      <View key={member.userId} style={styles.memberRow}>
                        <Avatar person={{ initials: getInitials(member.displayName), color: colors.avatarSage, avatarUrl: member.avatarUrl, online: false }} size={32} />
                        <View style={styles.personInfo}>
                          <Text numberOfLines={1} style={styles.memberName}>{member.displayName}</Text>
                          <Text numberOfLines={1} style={styles.personStatus}>{member.email}</Text>
                        </View>
                        {member.role === 'owner' && (
                          <View style={styles.ownerPill}><Text style={styles.ownerLabel}>Owner</Text></View>
                        )}
                      </View>
                    ))}
                  </View>
                )}

                <Pressable
                  accessibilityRole="button"
                  onPress={() => { setInvitingWorkspaceId(inviting ? null : workspace.id); setWorkspaceMessage(''); }}
                  style={({ pressed }) => [styles.inviteToggle, inviting && styles.inviteToggleActive, pressed && styles.pressed]}
                >
                  <Text style={[styles.inviteToggleText, inviting && styles.inviteToggleTextActive]}>
                    {inviting ? 'Close invite' : 'Invite by email'}
                  </Text>
                </Pressable>

                {inviting && (
                  <View style={styles.inviteForm}>
                    <TextInput
                      accessibilityLabel={`Email to invite to ${workspace.name}`}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      onChangeText={setInviteEmail}
                      onSubmitEditing={() => { if (!inviteDisabled) void handleSendWorkspaceInvite(); }}
                      placeholder="name@gmail.com"
                      placeholderTextColor={brand.textFaint}
                      returnKeyType="send"
                      selectionColor={brand.red}
                      style={styles.field}
                      value={inviteEmail}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={inviteDisabled}
                      onPress={() => { void handleSendWorkspaceInvite(); }}
                      style={({ pressed }) => [styles.primaryButton, inviteDisabled && styles.disabled, pressed && styles.pressed]}
                    >
                      {workspaceBusy
                        ? <ActivityIndicator size="small" color={brand.white} />
                        : <Text style={styles.primaryButtonText}>Send</Text>}
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })}

          {invites.length > 0 && (
            <View style={styles.invitesBlock}>
              <SectionHeader title="Invitations" count={invites.length} />
              {invites.map((invite) => (
                <View key={invite.id} style={styles.inviteCard}>
                  <View style={styles.inviteAccent} />
                  <View style={styles.personInfo}>
                    <Text numberOfLines={1} style={styles.personName}>{invite.workspaceName}</Text>
                    <Text numberOfLines={1} style={styles.personStatus}>Invited by {invite.inviterName}</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    disabled={acceptingInviteId === invite.id}
                    onPress={() => { void handleAcceptInvite(invite); }}
                    style={({ pressed }) => [styles.acceptButton, pressed && styles.pressed]}
                  >
                    {acceptingInviteId === invite.id
                      ? <ActivityIndicator size="small" color={brand.white} />
                      : <Text style={styles.acceptText}>Accept</Text>}
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          {workspaceMessage ? <Notice message={workspaceMessage} tone={workspaceTone} /> : null}

          <View style={styles.findPeople}>
            <SectionHeader title="Find people" />
            <View style={[styles.searchBox, searchFocused && styles.fieldFocused]}>
              <View style={styles.searchGlyph}>
                <View style={styles.searchLens} />
                <View style={styles.searchHandle} />
              </View>
              <TextInput
                accessibilityLabel="Search users by name or email"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                onBlur={() => setSearchFocused(false)}
                onChangeText={handleSearchChange}
                onFocus={() => setSearchFocused(true)}
                placeholder="Name or Gmail address"
                placeholderTextColor={brand.textFaint}
                selectionColor={brand.red}
                style={styles.searchInput}
                value={query}
              />
              {loading && <ActivityIndicator size="small" color={brand.white} />}
            </View>

            {error ? <Notice message={error} tone="error" /> : null}

            {query.trim().length < 2 ? (
              <Text style={styles.hint}>Only people who have already signed in to Talk R can be found.</Text>
            ) : !loading && users.length === 0 && !error ? (
              <View style={styles.softEmpty}>
                <Text style={styles.softEmptyTitle}>No one found</Text>
                <Text style={styles.softEmptyCopy}>Ask them to sign in to Talk R first, then search again.</Text>
              </View>
            ) : users.map((person) => (
              <Pressable
                key={person.userId}
                accessibilityRole="button"
                accessibilityLabel={`Message ${person.displayName}`}
                onPress={() => { void handleOpenUser(person); }}
                style={({ pressed }) => [styles.personRow, pressed && styles.pressed]}
              >
                <Avatar person={{ initials: getInitials(person.displayName), color: colors.avatarSage, avatarUrl: person.avatarUrl, online: false }} size={48} />
                <View style={styles.personInfo}>
                  <Text numberOfLines={1} style={styles.personName}>{person.displayName}</Text>
                  <Text numberOfLines={1} style={styles.personStatus}>{person.email}</Text>
                </View>
                {openingUserId === person.userId
                  ? <ActivityIndicator size="small" color={brand.white} />
                  : <Text style={styles.chevron}>›</Text>}
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {tab === 'Calls' && (
        <View style={styles.emptyCard}>
          <View style={styles.callBadgeOuter}>
            <View style={styles.callBadgeInner}>
              <View style={styles.callRing} />
              <View style={styles.callDot} />
            </View>
          </View>
          <Text style={styles.emptyTitle}>No recent calls</Text>
          <Text style={styles.emptyCopy}>Call history will appear here when calling is available.</Text>
        </View>
      )}

      {tab === 'Settings' && (
        <View style={styles.settingsWrap}>
          <View style={styles.profileCard}>
            <Avatar person={{ initials: getInitials(displayName), color: colors.avatarRose, avatarUrl, online: false }} size={60} />
            <View style={styles.personInfo}>
              <Text numberOfLines={1} style={styles.profileName}>{displayName}</Text>
              <Text numberOfLines={1} style={styles.personStatus}>{user?.email}</Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => { setSignOutError(''); void signOut().catch((cause: unknown) => setSignOutError(cause instanceof Error ? cause.message : 'Could not sign out.')); }}
            style={({ pressed }) => [styles.signOutButton, pressed && styles.pressed]}
          >
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
          {signOutError ? <Notice message={signOutError} tone="error" /> : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 32 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.5 },

  // Heading
  heading: { paddingHorizontal: 26, paddingTop: 28, paddingBottom: 24 },
  title: { color: brand.white, fontSize: 38, fontWeight: '700', letterSpacing: -1.5, lineHeight: 43 },
  period: { color: brand.red },
  subtitle: { color: brand.textMuted, fontSize: 14, lineHeight: 20, marginTop: 8 },

  // Sections
  peopleSection: { paddingHorizontal: 20 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sectionTitle: { color: brand.white, fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  countPill: { minWidth: 22, height: 22, paddingHorizontal: 7, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: brand.redSoft, borderWidth: 1, borderColor: brand.redBorder },
  countText: { color: brand.redLight, fontSize: 11, fontWeight: '700' },

  // Shared inputs and buttons
  field: {
    flex: 1, minHeight: 48, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1,
    borderColor: brand.glassBorder, backgroundColor: brand.field, color: brand.white, fontSize: 14,
  },
  fieldFocused: { borderColor: brand.red },
  primaryButton: {
    minHeight: 48, minWidth: 78, paddingHorizontal: 16, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: brand.red,
    shadowColor: brand.red, shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  primaryButtonText: { color: brand.white, fontSize: 13, fontWeight: '700', letterSpacing: 0.2 },

  // Workspaces
  createWorkspaceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  inlineLoading: { paddingVertical: 20 },
  workspaceCard: { marginBottom: 12, padding: 14, borderRadius: 20, backgroundColor: brand.glass, borderWidth: 1, borderColor: brand.glassBorder },
  workspaceMain: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  workspaceIcon: { width: 44, height: 44, borderRadius: 15, backgroundColor: brand.redSoft, borderWidth: 1, borderColor: brand.redBorder, alignItems: 'center', justifyContent: 'center' },
  workspaceIconText: { color: brand.redLight, fontWeight: '700', fontSize: 17 },
  memberList: { marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: brand.hairline },
  memberRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10 },
  memberName: { color: brand.white, fontSize: 13, fontWeight: '600' },
  ownerPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.1)' },
  ownerLabel: { color: brand.textMuted, fontSize: 11, fontWeight: '600' },
  inviteToggle: {
    alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 14, minHeight: 34, borderRadius: 17,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: brand.glassBorder, backgroundColor: 'rgba(255,255,255,0.06)',
  },
  inviteToggleActive: { backgroundColor: brand.redSoft, borderColor: brand.redBorder },
  inviteToggleText: { color: brand.white, fontSize: 12, fontWeight: '600' },
  inviteToggleTextActive: { color: brand.redLight },
  inviteForm: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },

  // Invitations
  invitesBlock: { marginTop: 10 },
  inviteCard: {
    minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingRight: 12, paddingLeft: 0,
    marginBottom: 10, borderRadius: 18, backgroundColor: brand.glass, borderWidth: 1, borderColor: brand.redBorder, overflow: 'hidden',
  },
  inviteAccent: { width: 4, alignSelf: 'stretch', backgroundColor: brand.red, marginRight: 2 },
  acceptButton: { minHeight: 38, minWidth: 74, paddingHorizontal: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: brand.red },
  acceptText: { color: brand.white, fontSize: 12, fontWeight: '700' },

  // Feedback
  notice: { marginVertical: 10, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 14, borderWidth: 1 },
  noticeSuccess: { backgroundColor: brand.successBg, borderColor: brand.successBorder },
  noticeError: { backgroundColor: brand.errorBg, borderColor: colors.error },
  noticeText: { fontSize: 12.5, lineHeight: 18 },

  // Find people
  findPeople: { marginTop: 22 },
  searchBox: {
    minHeight: 52, marginBottom: 8, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1,
    borderColor: brand.glassBorder, backgroundColor: brand.field, flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  searchGlyph: { width: 18, height: 18 },
  searchLens: { position: 'absolute', top: 0, left: 0, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: brand.textFaint },
  searchHandle: { position: 'absolute', right: 1, bottom: 2, width: 7, height: 2, borderRadius: 1, backgroundColor: brand.textFaint, transform: [{ rotate: '45deg' }] },
  searchInput: { flex: 1, color: brand.white, fontSize: 14, paddingVertical: 12 },
  hint: { color: brand.textFaint, fontSize: 12.5, lineHeight: 18, paddingHorizontal: 4, paddingVertical: 12 },
  softEmpty: { alignItems: 'center', paddingVertical: 22, paddingHorizontal: 24, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: brand.glassBorder, marginBottom: 8 },
  softEmptyTitle: { color: brand.white, fontSize: 14, fontWeight: '700' },
  softEmptyCopy: { color: brand.textMuted, fontSize: 12.5, lineHeight: 18, textAlign: 'center', marginTop: 4 },
  personRow: {
    minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, marginBottom: 8,
    borderRadius: 18, backgroundColor: brand.glass, borderWidth: 1, borderColor: brand.hairline,
  },
  personInfo: { flex: 1 },
  personName: { color: brand.white, fontSize: 15, fontWeight: '600' },
  personStatus: { color: brand.textMuted, fontSize: 12, marginTop: 3 },
  chevron: { color: brand.textFaint, fontSize: 26, paddingHorizontal: 6 },

  // Calls
  emptyCard: { marginHorizontal: 20, marginTop: 8, paddingVertical: 36, paddingHorizontal: 28, alignItems: 'center', backgroundColor: brand.glass, borderRadius: 24, borderWidth: 1, borderColor: brand.glassBorder },
  callBadgeOuter: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: brand.redSoft, borderWidth: 1, borderColor: brand.redBorder },
  callBadgeInner: { width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', backgroundColor: brand.glass, borderWidth: 1, borderColor: brand.glassBorder },
  callRing: { width: 26, height: 26, borderRadius: 13, borderWidth: 3, borderColor: brand.redLight },
  callDot: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: brand.redLight },
  emptyTitle: { color: brand.white, fontSize: 18, fontWeight: '700', letterSpacing: -0.2, marginTop: 20, marginBottom: 8 },
  emptyCopy: { maxWidth: 260, color: brand.textMuted, fontSize: 13.5, lineHeight: 20, textAlign: 'center' },

  // Settings
  settingsWrap: { paddingHorizontal: 20 },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 22, backgroundColor: brand.glass, borderWidth: 1, borderColor: brand.glassBorder },
  profileName: { color: brand.white, fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  signOutButton: {
    marginTop: 14, minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: brand.errorBg, borderWidth: 1, borderColor: colors.error,
  },
  signOutText: { color: brand.errorText, fontSize: 14, fontWeight: '700' },
});