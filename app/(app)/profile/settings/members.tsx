import { useEffect, useRef, useState } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, Alert, ActivityIndicator, Animated, PanResponder,
  KeyboardAvoidingView, Platform, RefreshControl
} from 'react-native'
import { Image } from 'expo-image'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useJournalStore, useJournal } from '@/store/journal.store'
import { useAuthStore } from '@/store/auth.store'
import { invitationsService } from '@/services/invitations.service'
import { journalService } from '@/services/journal.service'
import { useSubscription } from '@/hooks/useSubscription'
import { colors, fonts, spacing } from '@/lib/theme'
import { MemberDetailSheet, DetailMember } from '@/components/MemberDetailSheet'

type Member = {
  user_id: string
  role: string
  accepted_at?: string | null
  profiles: { display_name: string; avatar_url: string | null; id: string }
}

type PendingInvite = {
  id: string
  email: string | null
  token: string
  role: string
}

type OwnedJournal = { id: string; name: string; type: string }

const AVATAR_COLORS = ['#9a9080', '#6a6860', '#b8b0a0', '#1a1a16', '#7a7060']
function avatarColor(id: string): string {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (Math.imul(31, h) + id.charCodeAt(i)) | 0
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length]
}

export default function MembersScreen() {
  const router = useRouter()
  const { from, journalId: journalIdParam } = useLocalSearchParams<{ from?: string; journalId?: string }>()
  const { journal: journalStore, setActiveSharedJournalId, setFeedMode } = useJournalStore()
  const personalJournal = useJournal()
  const { user } = useAuthStore()
  const { isPlus } = useSubscription()

  // ─── Co-author state (Plus, shared journals) ──────────────────────────────
  const [ownedJournals, setOwnedJournals] = useState<OwnedJournal[]>([])
  const [joinedJournals, setJoinedJournals] = useState<OwnedJournal[]>([])
  const [selectedJournalId, setSelectedJournalId] = useState<string | null>(null)
  const [selectedJournalIds, setSelectedJournalIds] = useState<string[]>([])
  const [coAuthors, setCoAuthors] = useState<Member[]>([])
  const [pendingCoAuthorInvites, setPendingCoAuthorInvites] = useState<PendingInvite[]>([])
  const [isLoadingCoAuthors, setIsLoadingCoAuthors] = useState(false)
  // Map of user_id → shared journals they co-author — used to badge connections with journal links
  const [coAuthorJournalMap, setCoAuthorJournalMap] = useState<Record<string, { id: string; name: string }[]>>({})

  const [showCoAuthorInvite, setShowCoAuthorInvite] = useState(false)
  const [coAuthorEmail, setCoAuthorEmail] = useState('')
  const [isSendingCoAuthor, setIsSendingCoAuthor] = useState(false)

  // ─── Received invitations (invites sent TO the current user) ─────────────
  type ReceivedInvite = {
    id: string; token: string; role: string; invited_by: string; journal_id: string; created_at: string
    inviter: { display_name: string; avatar_url: string | null } | null
    journal: { name: string } | null
  }
  const [receivedInvites, setReceivedInvites] = useState<ReceivedInvite[]>([])
  const [actingOnInviteId, setActingOnInviteId] = useState<string | null>(null)

  // ─── Connection state (personal journal) ─────────────────────────────────
  const [connections, setConnections] = useState<Member[]>([])
  const [pendingConnectionInvites, setPendingConnectionInvites] = useState<PendingInvite[]>([])
  const [isLoadingConnections, setIsLoadingConnections] = useState(false)

  const [showConnectionInvite, setShowConnectionInvite] = useState(false)
  const [connectionEmail, setConnectionEmail] = useState('')
  const [isSendingConnection, setIsSendingConnection] = useState(false)

  const [detailMember, setDetailMember] = useState<DetailMember | null>(null)
  const [connectingUserId, setConnectingUserId] = useState<string | null>(null)
  // All co-authors across all owned journals (for connection invite suggestions)
  const [allCoAuthors, setAllCoAuthors] = useState<Member[]>([])
  // User IDs with a pending/sent connection invite — hide from suggestions
  const [sentConnectionInviteUserIds, setSentConnectionInviteUserIds] = useState<Set<string>>(new Set())

  // Emails that have already been invited during this session
  const [blockedEmails, setBlockedEmails] = useState<string[]>([])

  // ─── Joined journal member visibility ─────────────────────────────────────
  const [expandedJournalId, setExpandedJournalId] = useState<string | null>(null)
  const [joinedJournalMembers, setJoinedJournalMembers] = useState<Member[]>([])
  const [isLoadingJoinedMembers, setIsLoadingJoinedMembers] = useState(false)

  // ─── Load owned and joined shared journals ────────────────────────────────
  const [isRefreshing, setIsRefreshing] = useState(false)

  async function loadMemberJournals() {
    if (!user || !isPlus) return
    try {
      const shared = await journalService.getMemberJournals(user.id)
      const owned = shared
        .filter((j) => (j as any).role === 'owner' && (j as any).type !== 'personal')
        .map((j) => ({ id: j.id, name: j.name, type: j.type }))
      const joined = shared
        .filter((j) => (j as any).role === 'co_author' && (j as any).type !== 'personal')
        .map((j) => ({ id: j.id, name: j.name, type: j.type }))
      setOwnedJournals(owned)
      setJoinedJournals(joined)
      
      if (owned.length > 0) {
        try {
          const results = await Promise.all(owned.map((j) => invitationsService.getMembers(j.id)))
          const map: Record<string, { id: string; name: string }[]> = {}
          const allMembers: Member[] = []
          results.forEach((members, idx) => {
            const journal = owned[idx]
            ; (members as any[]).forEach((m: any) => {
              if (m.role === 'co_author') {
                if (!map[m.user_id]) map[m.user_id] = []
                map[m.user_id].push({ id: journal.id, name: journal.name })
                if (!allMembers.some((am) => am.user_id === m.user_id)) allMembers.push(m)
              }
            })
          })
          setCoAuthorJournalMap(map)
          setAllCoAuthors(allMembers)
        } catch {}
      }
      
      const paramInOwned = journalIdParam ? owned.find((j) => j.id === journalIdParam) : null
      const paramInJoined = journalIdParam ? joined.find((j) => j.id === journalIdParam) : null
      const preselect = paramInOwned?.id ?? paramInJoined?.id ?? owned[0]?.id ?? joined[0]?.id ?? null
      
      // If we already have a selected journal, don't change it unless it's no longer valid
      if (selectedJournalId && (owned.find(j => j.id === selectedJournalId) || joined.find(j => j.id === selectedJournalId))) {
        // Keeps current selection
      } else if (preselect) {
        setSelectedJournalId(preselect)
        setSelectedJournalIds(paramInOwned ? [preselect] : [])
      }
    } catch {
      setOwnedJournals([])
      setJoinedJournals([])
    }
  }

  async function loadReceivedInvites() {
    try {
      const invites = await invitationsService.getReceivedPendingInvitations()
      setReceivedInvites(invites)
    } catch {}
  }

  async function refresh() {
    setIsRefreshing(true)
    try {
      await Promise.all([
        loadMemberJournals(),
        loadReceivedInvites(),
        selectedJournalId ? loadCoAuthors(selectedJournalId) : Promise.resolve(),
        personalJournal?.id ? loadConnections(personalJournal.id) : Promise.resolve(),
        expandedJournalId ? (async () => {
          try {
            const memberData = await invitationsService.getMembers(expandedJournalId)
            setJoinedJournalMembers((memberData as any) ?? [])
          } catch {}
        })() : Promise.resolve()
      ])
    } finally {
      setIsRefreshing(false)
    }
  }

  useEffect(() => {
    loadMemberJournals()
  }, [user?.id, isPlus])

  // Re-apply journal param on back-and-forth nav
  useEffect(() => {
    if (!journalIdParam) return
    const ownedMatch = ownedJournals.find((j) => j.id === journalIdParam)
    const joinedMatch = joinedJournals.find((j) => j.id === journalIdParam)
    const match = ownedMatch ?? joinedMatch
    if (match) {
      setSelectedJournalId(match.id)
      if (ownedMatch) setSelectedJournalIds([match.id])
    }
  }, [journalIdParam])

  useEffect(() => {
    if (selectedJournalId) loadCoAuthors(selectedJournalId)
  }, [selectedJournalId])

  // ─── Load connections ─────────────────────────────────────────────────────
  useEffect(() => {
    if (personalJournal?.id) loadConnections(personalJournal.id)
  }, [personalJournal?.id])

  // ─── Load received invitations (runs once on mount, independent of journal) ─
  useEffect(() => {
    loadReceivedInvites()
  }, [])

  async function toggleJournalMembers(journalId: string) {
    if (expandedJournalId === journalId) {
      setExpandedJournalId(null)
      return
    }
    setExpandedJournalId(journalId)
    setIsLoadingJoinedMembers(true)
    try {
      const memberData = await invitationsService.getMembers(journalId)
      setJoinedJournalMembers((memberData as any) ?? [])
    } catch {
      setJoinedJournalMembers([])
    } finally {
      setIsLoadingJoinedMembers(false)
    }
  }

  async function loadCoAuthors(journalId: string) {
    setIsLoadingCoAuthors(true)
    try {
      const [memberData, inviteData] = await Promise.all([
        invitationsService.getMembers(journalId),
        invitationsService.getPendingInvitations(journalId),
      ])
      setCoAuthors(((memberData as any) ?? []).filter(
        (m: Member) => m.role === 'co_author'
      ))
      setPendingCoAuthorInvites((inviteData ?? []).filter((i) => i.role === 'co_author'))
    } catch {
      setCoAuthors([])
      setPendingCoAuthorInvites([])
    } finally {
      setIsLoadingCoAuthors(false)
    }
  }

  async function loadConnections(journalId: string) {
    setIsLoadingConnections(true)
    try {
      const [memberData, inviteData] = await Promise.all([
        invitationsService.getMembers(journalId),
        invitationsService.getPendingInvitations(journalId),
      ])
      setConnections(((memberData as any) ?? []).filter((m: Member) => m.role === 'connection'))
      setPendingConnectionInvites((inviteData ?? []).filter((i) => i.role === 'connection'))
    } catch {
      setConnections([])
      setPendingConnectionInvites([])
    } finally {
      setIsLoadingConnections(false)
    }
  }

  // ─── Co-author actions ────────────────────────────────────────────────────
  function confirmRemoveCoAuthor(member: Member) {
    if (!selectedJournalId) return
    const name = member.profiles?.display_name ?? 'this co-author'
    Alert.alert(`Remove ${name} as Co-Author?`, 'They will lose access to the journal and all shared entries.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove', style: 'destructive',
        onPress: async () => {
          try {
            if (selectedJournalId) invitationsService.notifyRemoval(selectedJournalId, member.user_id, 'co_author').catch(() => { })
            await invitationsService.removeCoAuthorFromAllJournals(member.user_id)
            setCoAuthors((prev) => prev.filter((m) => m.user_id !== member.user_id))
          } catch {
            Alert.alert('Error', 'Could not remove co-author.')
          }
        },
      },
    ])
  }

  async function sendCoAuthorInvite() {
    const email = coAuthorEmail.trim().toLowerCase()
    const targets = selectedJournalIds.length > 0 ? selectedJournalIds : (selectedJournalId ? [selectedJournalId] : [])
    if (!targets.length || !email) return

    if (blockedEmails.includes(email)) {
      Alert.alert('Already invited', `${email} has already been invited or is connected.`)
      return
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Alert.alert('Invalid email', 'Please enter a valid email address.')
      return
    }

    const isAlreadyInvited = pendingCoAuthorInvites.some(i => i.email?.toLowerCase() === email)
    if (isAlreadyInvited) {
      Alert.alert('Already invited', `${email} has already been invited. They should have a link in their inbox.`)
      return
    }

    setIsSendingCoAuthor(true)
    try {
      await Promise.all(targets.map((jid) => invitationsService.sendInvitation(jid, email, 'co_author')))
      const label = targets.length > 1 ? `${targets.length} journals` : 'your journal'
      Alert.alert('Invite sent', `An invite to ${label} has been sent to ${email}.`)
      setBlockedEmails((prev) => [...prev, email])
      setCoAuthorEmail('')
      setShowCoAuthorInvite(false)
      setSelectedJournalIds([])
      if (selectedJournalId) loadCoAuthors(selectedJournalId)
    } catch (err: any) {
      let message = err?.message ?? 'Could not send invite.'
      if (message.toLowerCase().includes('active invitation already exists')) {
        message = `${email} has already been invited. They should have a link in their inbox.`
        setBlockedEmails((prev) => [...prev, email])
      }
      Alert.alert('Already invited', message)
    } finally {
      setIsSendingCoAuthor(false)
    }
  }

  function resendCoAuthorInvite(invite: PendingInvite) {
    if (!selectedJournalId) return
    Alert.alert('Resend invite', invite.email ? `Invited: ${invite.email}` : 'Link invite', [
      ...(invite.email ? [{
        text: 'Send email again',
        onPress: async () => {
          try {
            await invitationsService.cancelInvitation(invite.id)
            await invitationsService.sendInvitation(selectedJournalId, invite.email!, 'co_author')
            Alert.alert('Sent', `Invite resent to ${invite.email}.`)
            loadCoAuthors(selectedJournalId)
          } catch (err: any) {
            Alert.alert('Error', err?.message ?? 'Could not resend invite.')
          }
        },
      }] : []),
      { text: 'Cancel', style: 'cancel' },
    ])
  }

  function confirmCancelCoAuthorInvite(invite: PendingInvite) {
    Alert.alert('Cancel invite', invite.email ? `Cancel invite to ${invite.email}?` : 'Cancel this invite?', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Cancel invite', style: 'destructive',
        onPress: async () => {
          try {
            await invitationsService.cancelInvitation(invite.id)
            setPendingCoAuthorInvites((prev) => prev.filter((i) => i.id !== invite.id))
          } catch {
            Alert.alert('Error', 'Could not cancel invite.')
          }
        },
      },
    ])
  }

  // ─── Connection actions ───────────────────────────────────────────────────
  function confirmRemoveConnection(member: Member) {
    if (!personalJournal?.id) return
    const name = member.profiles?.display_name ?? 'this connection'
    Alert.alert(`Remove ${name}?`, 'You will both no longer see each other\'s shared entries.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove', style: 'destructive',
        onPress: async () => {
          try {
            invitationsService.notifyRemoval(personalJournal.id, member.user_id, 'connection').catch(() => { })
            await invitationsService.removeConnection(personalJournal.id, member.user_id, user!.id)
            setConnections((prev) => prev.filter((m) => m.user_id !== member.user_id))
          } catch {
            Alert.alert('Error', 'Could not remove connection.')
          }
        },
      },
    ])
  }

  async function sendConnectionInvite() {
    const email = connectionEmail.trim().toLowerCase()
    if (!personalJournal?.id || !email) return

    if (blockedEmails.includes(email)) {
      Alert.alert('Already invited', `${email} has already been invited or is connected.`)
      return
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Alert.alert('Invalid email', 'Please enter a valid email address.')
      return
    }

    const isAlreadyInvited = pendingConnectionInvites.some(i => i.email?.toLowerCase() === email)
    if (isAlreadyInvited) {
      Alert.alert('Already invited', `${email} has already been invited. They should have a link in their inbox.`)
      return
    }

    setIsSendingConnection(true)
    try {
      await invitationsService.sendInvitation(personalJournal.id, email, 'connection')
      Alert.alert('Invite sent', `${email} will be able to view your shared entries.`)
      setBlockedEmails((prev) => [...prev, email])
      setConnectionEmail('')
      setShowConnectionInvite(false)
      loadConnections(personalJournal.id)
    } catch (err: any) {
      let message = err?.message ?? 'Could not send invite.'
      if (message.toLowerCase().includes('active invitation already exists')) {
        message = `${email} has already been invited. They should have a link in their inbox.`
        setBlockedEmails((prev) => [...prev, email])
      }
      Alert.alert('Already invited', message)
    } finally {
      setIsSendingConnection(false)
    }
  }

  function confirmCancelConnectionInvite(invite: PendingInvite) {
    Alert.alert('Cancel invite', invite.email ? `Cancel invite to ${invite.email}?` : 'Cancel this invite?', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Cancel invite', style: 'destructive',
        onPress: async () => {
          try {
            await invitationsService.cancelInvitation(invite.id)
            setPendingConnectionInvites((prev) => prev.filter((i) => i.id !== invite.id))
          } catch {
            Alert.alert('Error', 'Could not cancel invite.')
          }
        },
      },
    ])
  }

  // ─── Connect a co-author as a connection ─────────────────────────────────
  async function inviteCoAuthorAsConnection(member: Member) {
    if (!personalJournal?.id || connectingUserId) return
    setConnectingUserId(member.user_id)
    try {
      const email = await invitationsService.getMemberEmail(member.user_id)
      if (!email) {
        Alert.alert('Cannot connect', "Could not retrieve this co-author's email.")
        return
      }
      await invitationsService.sendInvitation(personalJournal.id, email, 'connection')
      setSentConnectionInviteUserIds((prev) => new Set([...prev, member.user_id]))
      Alert.alert('Invite sent', `${member.profiles.display_name} will receive a connection invite.`)
      setShowConnectionInvite(false)
      loadConnections(personalJournal.id)
    } catch (err: any) {
      const message = err?.message ?? 'Could not send invite.'
      if (message.toLowerCase().includes('active invitation already exists')) {
        setSentConnectionInviteUserIds((prev) => new Set([...prev, member.user_id]))
        Alert.alert('Already invited', `${member.profiles.display_name} already has a pending connection invite.`)
      } else {
        Alert.alert('Error', message)
      }
    } finally {
      setConnectingUserId(null)
    }
  }

  // ─── Received invite actions ──────────────────────────────────────────────
  async function acceptReceivedInvite(invite: { id: string; token: string; role: string }) {
    if (actingOnInviteId) return
    setActingOnInviteId(invite.id)
    try {
      await invitationsService.acceptInvitation(invite.token)
      setReceivedInvites((prev) => prev.filter((i) => i.id !== invite.id))
      // Reload the relevant list so the accepted member appears immediately
      if (invite.role === 'connection' && personalJournal?.id) loadConnections(personalJournal.id)
      if (invite.role === 'co_author' && selectedJournalId) loadCoAuthors(selectedJournalId)
    } catch (err: any) {
      Alert.alert('Could not accept', err?.message ?? 'Please try again.')
    } finally {
      setActingOnInviteId(null)
    }
  }

  async function declineReceivedInvite(inviteId: string) {
    if (actingOnInviteId) return
    setActingOnInviteId(inviteId)
    try {
      await invitationsService.declineInvitation(inviteId)
      setReceivedInvites((prev) => prev.filter((i) => i.id !== inviteId))
    } catch {
      Alert.alert('Error', 'Could not decline invite. Please try again.')
    } finally {
      setActingOnInviteId(null)
    }
  }

  function handleJournalTap(journalId: string) {
    setActiveSharedJournalId(journalId)
    setFeedMode('shared')
    setDetailMember(null)
    router.navigate('/(app)/feed' as any)
  }

  // ─── Tab state: default connections, switch to co-authors if coming from journal ──
  const [activeTab, setActiveTab] = useState<'connections' | 'co-authors'>(
    journalIdParam ? 'co-authors' : 'connections'
  )

  // When journalIdParam arrives (back-nav), switch to co-authors and open invite form directly
  useEffect(() => {
    if (journalIdParam) {
      setActiveTab('co-authors')
      setShowCoAuthorInvite(true)
    }
  }, [journalIdParam])

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.nav}>
        <TouchableOpacity onPress={() => from === 'feed' ? router.navigate('/(app)/feed' as any) : router.back()} hitSlop={12} activeOpacity={0.7}>
          <Ionicons name="chevron-back" size={22} color={colors.ink} />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Members</Text>
        <View style={{ width: 22 }} />
      </View>

      {/* Tab toggle — only shown for Plus when not in focused invite mode */}
      {isPlus && !journalIdParam && (
        <View style={styles.toggle}>
          <TouchableOpacity
            style={[styles.toggleTab, activeTab === 'connections' && styles.toggleTabActive]}
            onPress={() => setActiveTab('connections')}
            activeOpacity={0.7}
          >
            <Text style={[styles.toggleLabel, activeTab === 'connections' ? styles.toggleLabelActive : styles.toggleLabelInactive]}>
              Connections
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleTab, activeTab === 'co-authors' && styles.toggleTabActive]}
            onPress={() => setActiveTab('co-authors')}
            activeOpacity={0.7}
          >
            <Text style={[styles.toggleLabel, activeTab === 'co-authors' ? styles.toggleLabelActive : styles.toggleLabelInactive]}>
              Co-Authors
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={colors.ink} />}
        >

          {/* ── Co-Authors tab (Plus only) ─────────────────────────────────── */}
          {isPlus && activeTab === 'co-authors' && (
            <>
              {/* Focused invite-only view when arriving from a specific journal */}
              {/* Received co-author invites — always shown when present */}
              {receivedInvites.filter((i) => i.role === 'co_author').length > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionLabel}>Pending Invitations</Text>
                  <View style={styles.memberList}>
                    {receivedInvites.filter((i) => i.role === 'co_author').map((invite, idx, arr) => {
                      const name = invite.inviter?.display_name ?? 'Someone'
                      const initial = name.charAt(0).toUpperCase()
                      const color = avatarColor(invite.invited_by)
                      const isActing = actingOnInviteId === invite.id
                      const journalName = invite.journal?.name
                      const inviteText = journalName
                        ? `${name} invited you as a co-author in ${journalName}.`
                        : `${name} invited you as a co-author.`
                      return (
                        <View key={invite.id} style={[styles.memberRow, idx < arr.length - 1 && styles.memberRowBorder]}>
                          <View style={[styles.avatar, { backgroundColor: color }]}>
                            <Text style={styles.avatarInitial}>{initial}</Text>
                          </View>
                          <View style={styles.memberInfo}>
                            <Text style={styles.memberName}>{inviteText}</Text>
                          </View>
                          <View style={styles.pendingActions}>
                            {isActing ? (
                              <ActivityIndicator size="small" color={colors.inkTertiary} />
                            ) : (
                              <>
                                <TouchableOpacity onPress={() => acceptReceivedInvite(invite)} hitSlop={8} activeOpacity={0.7}>
                                  <Text style={styles.actionLink}>Accept</Text>
                                </TouchableOpacity>
                                <TouchableOpacity onPress={() => declineReceivedInvite(invite.id)} hitSlop={8} activeOpacity={0.7}>
                                  <Text style={[styles.actionLink, styles.actionLinkDestructive]}>Decline</Text>
                                </TouchableOpacity>
                              </>
                            )}
                          </View>
                        </View>
                      )
                    })}
                  </View>
                </View>
              )}

              {journalIdParam ? (
                <View style={styles.inviteBlock}>
                  <Text style={styles.sectionLabel}>
                    {ownedJournals.find((j) => j.id === journalIdParam)?.name
                      ? `Invite to ${ownedJournals.find((j) => j.id === journalIdParam)!.name}`
                      : 'Invite a Co-Author'}
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={coAuthorEmail}
                    onChangeText={setCoAuthorEmail}
                    placeholder="Email address"
                    placeholderTextColor={colors.inkTertiary}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoFocus
                    returnKeyType="send"
                    onSubmitEditing={sendCoAuthorInvite}
                  />
                  <TouchableOpacity
                    style={[styles.sendBtn, (!coAuthorEmail.trim() || isSendingCoAuthor) && styles.sendBtnDisabled]}
                    onPress={sendCoAuthorInvite}
                    disabled={!coAuthorEmail.trim() || isSendingCoAuthor}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.sendBtnLabel}>{isSendingCoAuthor ? 'Sending…' : 'Send Invite.'}</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  {ownedJournals.length === 0 && joinedJournals.length > 0 ? (
                    /* ── Co-author view: user is a member, not an owner ── */
                    <JoinedJournalsList
                      journals={joinedJournals}
                      expandedJournalId={expandedJournalId}
                      members={joinedJournalMembers}
                      isLoading={isLoadingJoinedMembers}
                      onToggle={toggleJournalMembers}
                      onMemberTap={(m) => setDetailMember({ user_id: m.user_id, display_name: m.profiles.display_name, avatar_url: m.profiles.avatar_url, role: m.role, accepted_at: m.accepted_at ?? null })}
                    />
                  ) : ownedJournals.length === 0 ? (
                    /* ── Empty: no journals at all ── */
                    <View style={styles.emptyState}>
                      <View style={styles.emptyRule} />
                      <Text style={styles.emptyHeadline}>No shared journals yet.</Text>
                      <Text style={styles.emptySub}>You can create your own shared journal, or ask a co-author to invite you to theirs.</Text>
                    </View>
                  ) : (
                    /* ── Owner view ── */
                    <>
                      {/* Journals I've joined — shown first when present */}
                      {joinedJournals.length > 0 && (
                        <JoinedJournalsList
                          journals={joinedJournals}
                          expandedJournalId={expandedJournalId}
                          members={joinedJournalMembers}
                          isLoading={isLoadingJoinedMembers}
                          onToggle={toggleJournalMembers}
                          onMemberTap={(m) => setDetailMember({ user_id: m.user_id, display_name: m.profiles.display_name, avatar_url: m.profiles.avatar_url, role: m.role, accepted_at: m.accepted_at ?? null })}
                        />
                      )}

                      {/* Journal selector — only shown when owner has multiple journals */}
                      {ownedJournals.length > 1 && (
                        <View style={styles.journalSelectorRow}>
                          {ownedJournals.map((j) => (
                            <TouchableOpacity
                              key={j.id}
                              style={[styles.journalSelectorPill, selectedJournalId === j.id && styles.journalSelectorPillActive]}
                              onPress={() => setSelectedJournalId(j.id)}
                              activeOpacity={0.7}
                            >
                              <Text style={[styles.journalSelectorLabel, selectedJournalId === j.id && styles.journalSelectorLabelActive]}>
                                {j.name}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}

                      {/* Invited co-authors */}
                      <View style={styles.section}>
                        <Text style={styles.sectionLabel}>Invited Co-Authors</Text>
                        {isLoadingCoAuthors ? (
                          <View style={styles.loadingRow}><ActivityIndicator size="small" color={colors.inkTertiary} /></View>
                        ) : coAuthors.length === 0 && pendingCoAuthorInvites.length === 0 ? (
                          <View style={styles.emptyState}>
                            <View style={styles.emptyRule} />
                            <Text style={styles.emptyHeadline}>No co-authors yet.</Text>
                            <Text style={styles.emptySub}>Invite someone to write entries together.</Text>
                          </View>
                        ) : (
                          <MemberList
                            members={coAuthors}
                            pendingInvites={pendingCoAuthorInvites}
                            onRemove={confirmRemoveCoAuthor}
                            onResend={resendCoAuthorInvite}
                            onCancelInvite={confirmCancelCoAuthorInvite}
                            onConnect={inviteCoAuthorAsConnection}
                            alreadyConnectedIds={new Set(connections.map((c) => c.user_id))}
                            pendingConnectionIds={sentConnectionInviteUserIds}
                            connectingUserId={connectingUserId}
                            onTap={(m) => setDetailMember({ user_id: m.user_id, display_name: m.profiles.display_name, avatar_url: m.profiles.avatar_url, role: m.role, accepted_at: m.accepted_at ?? null, isAlsoConnection: connections.some((c) => c.user_id === m.user_id) })}
                          />
                        )}
                      </View>

                      {/* Invite form — journal picker + email, revealed on button tap */}
                      {showCoAuthorInvite ? (
                        <View style={styles.inviteBlock}>
                          <View style={styles.inviteHeader}>
                            <Text style={styles.sectionLabel}>Invite a Co-Author</Text>
                            <TouchableOpacity onPress={() => { setShowCoAuthorInvite(false); setCoAuthorEmail(''); setSelectedJournalIds([]) }} hitSlop={10} activeOpacity={0.7}>
                              <Text style={styles.closeBtn}>✕</Text>
                            </TouchableOpacity>
                          </View>

                          {/* Journal picker — inside the form */}
                          <View style={styles.journalCheckList}>
                            {ownedJournals.map((j, i) => {
                              const checked = selectedJournalIds.includes(j.id) || (!selectedJournalIds.length && j.id === selectedJournalId)
                              return (
                                <TouchableOpacity
                                  key={j.id}
                                  style={[styles.journalCheckRow, i < ownedJournals.length - 1 && styles.journalCheckRowBorder]}
                                  onPress={() => {
                                    setSelectedJournalIds((prev) =>
                                      prev.includes(j.id) ? prev.filter((id) => id !== j.id) : [...prev, j.id]
                                    )
                                    setSelectedJournalId(j.id)
                                  }}
                                  activeOpacity={0.7}
                                >
                                  <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                                    {checked && <Text style={styles.checkmark}>✓</Text>}
                                  </View>
                                  <Text style={styles.journalCheckLabel}>{j.name}</Text>
                                </TouchableOpacity>
                              )
                            })}
                          </View>

                          <TextInput
                            style={styles.input}
                            value={coAuthorEmail}
                            onChangeText={setCoAuthorEmail}
                            placeholder="Email address"
                            placeholderTextColor={colors.inkTertiary}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoFocus
                            returnKeyType="send"
                            onSubmitEditing={sendCoAuthorInvite}
                          />
                          <TouchableOpacity
                            style={[styles.sendBtn, (!coAuthorEmail.trim() || isSendingCoAuthor) && styles.sendBtnDisabled]}
                            onPress={sendCoAuthorInvite}
                            disabled={!coAuthorEmail.trim() || isSendingCoAuthor}
                            activeOpacity={0.85}
                          >
                            <Text style={styles.sendBtnLabel}>{isSendingCoAuthor ? 'Sending…' : 'Send Invite.'}</Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <TouchableOpacity style={styles.addBtn} onPress={() => setShowCoAuthorInvite(true)} activeOpacity={0.85}>
                          <Text style={styles.addBtnLabel}>Invite a Co-Author.</Text>
                        </TouchableOpacity>
                      )}

                    </>
                  )}
                </>
              )}
            </>
          )}

          {/* ── Connections tab ───────────────────────────────────────────── */}
          {(!isPlus || activeTab === 'connections') && (
            <>
              {/* Received connection invites */}
              {receivedInvites.filter((i) => i.role === 'connection').length > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionLabel}>Pending Invitations</Text>
                  <View style={styles.memberList}>
                    {receivedInvites.filter((i) => i.role === 'connection').map((invite, idx, arr) => {
                      const name = invite.inviter?.display_name ?? 'Someone'
                      const initial = name.charAt(0).toUpperCase()
                      const color = avatarColor(invite.invited_by)
                      return (
                        <View key={invite.id} style={[styles.memberRow, idx < arr.length - 1 && styles.memberRowBorder]}>
                          <View style={[styles.avatar, { backgroundColor: color }]}>
                            <Text style={styles.avatarInitial}>{initial}</Text>
                          </View>
                          <View style={styles.memberInfo}>
                            <Text style={styles.memberName}>{name} invited you to connect.</Text>
                          </View>
                          <View style={styles.pendingActions}>
                            <TouchableOpacity onPress={() => acceptReceivedInvite(invite)} hitSlop={8} activeOpacity={0.7}>
                              <Text style={styles.actionLink}>Accept</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => declineReceivedInvite(invite.id)} hitSlop={8} activeOpacity={0.7}>
                              <Text style={[styles.actionLink, styles.actionLinkDestructive]}>Decline</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      )
                    })}
                  </View>
                </View>
              )}

              {/* Outgoing pending connection invites */}
              {pendingConnectionInvites.length > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionLabel}>Pending Invites</Text>
                  <View style={styles.memberList}>
                    {pendingConnectionInvites.map((invite, idx, arr) => (
                      <View key={invite.id} style={[styles.memberRow, idx < arr.length - 1 && styles.memberRowBorder]}>
                        <View style={styles.avatarGhost}>
                          <Ionicons name="person-outline" size={14} color={colors.inkTertiary} />
                        </View>
                        <View style={styles.memberInfo}>
                          <Text style={styles.memberName} numberOfLines={1}>{invite.email ?? 'Pending invite'}</Text>
                          <Text style={styles.memberRole}>PENDING</Text>
                        </View>
                        <TouchableOpacity onPress={() => confirmCancelConnectionInvite(invite)} hitSlop={8} activeOpacity={0.7}>
                          <Text style={[styles.actionLink, styles.actionLinkDestructive]}>Cancel</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Current Connections</Text>
                {isLoadingConnections ? (
                  <View style={styles.loadingRow}><ActivityIndicator size="small" color={colors.inkTertiary} /></View>
                ) : connections.length === 0 ? (
                  <View style={styles.emptyState}>
                    <View style={styles.emptyRule} />
                    <Text style={styles.emptyHeadline}>No connections yet.</Text>
                    <Text style={styles.emptySub}>Invite people to see what you choose to share.</Text>
                  </View>
                ) : (
                  <MemberList
                    members={connections}
                    pendingInvites={[]}
                    onRemove={confirmRemoveConnection}
                    onCancelInvite={confirmCancelConnectionInvite}
                    hideRoleLabel
                    coAuthorJournalMap={coAuthorJournalMap}
                    onJournalTap={handleJournalTap}
                    onTap={(m) => setDetailMember({ user_id: m.user_id, display_name: m.profiles.display_name, avatar_url: m.profiles.avatar_url, role: m.role, accepted_at: m.accepted_at ?? null })}
                  />
                )}
              </View>

              {showConnectionInvite ? (
                <View style={styles.inviteBlock}>
                  <View style={styles.inviteHeader}>
                    <Text style={styles.sectionLabel}>Invite a Connection</Text>
                    <TouchableOpacity onPress={() => { setShowConnectionInvite(false); setConnectionEmail('') }} hitSlop={10} activeOpacity={0.7}>
                      <Text style={styles.closeBtn}>✕</Text>
                    </TouchableOpacity>
                  </View>

                  <TextInput
                    style={styles.input}
                    value={connectionEmail}
                    onChangeText={setConnectionEmail}
                    placeholder="Email address"
                    placeholderTextColor={colors.inkTertiary}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    returnKeyType="send"
                    onSubmitEditing={sendConnectionInvite}
                  />
                  <TouchableOpacity
                    style={[styles.sendBtn, (!connectionEmail.trim() || isSendingConnection) && styles.sendBtnDisabled]}
                    onPress={sendConnectionInvite}
                    disabled={!connectionEmail.trim() || isSendingConnection}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.sendBtnLabel}>{isSendingConnection ? 'Sending…' : 'Send Invite.'}</Text>
                  </TouchableOpacity>

                  {/* Co-author quick-connect suggestions */}
                  {(() => {
                    const suggestions = allCoAuthors.filter(
                      (ca) =>
                        !connections.some((c) => c.user_id === ca.user_id) &&
                        !sentConnectionInviteUserIds.has(ca.user_id)
                    )
                    if (!suggestions.length) return null
                    return (
                      <View style={styles.suggestionBlock}>
                        <Text style={styles.suggestionLabel} numberOfLines={1}>Invite Connection from Co-Authors</Text>
                        <View style={styles.memberList}>
                          {suggestions.map((ca, idx, arr) => {
                            const name = ca.profiles?.display_name ?? ''
                            const initial = name.charAt(0).toUpperCase()
                            const isConnecting = connectingUserId === ca.user_id
                            return (
                              <TouchableOpacity
                                key={ca.user_id}
                                style={[styles.memberRow, idx < arr.length - 1 && styles.memberRowBorder]}
                                onPress={() => inviteCoAuthorAsConnection(ca)}
                                activeOpacity={0.7}
                                disabled={!!connectingUserId}
                              >
                                <View style={[styles.avatar, { backgroundColor: avatarColor(ca.user_id) }]}>
                                  {ca.profiles?.avatar_url
                                    ? <Image source={{ uri: ca.profiles.avatar_url }} style={styles.avatarImage} contentFit="cover" />
                                    : <Text style={styles.avatarInitial}>{initial}</Text>
                                  }
                                </View>
                                <View style={styles.memberInfo}>
                                  <Text style={styles.memberName} numberOfLines={1}>{name}</Text>
                                </View>
                                {isConnecting
                                  ? <ActivityIndicator size="small" color={colors.inkTertiary} />
                                  : <Text style={styles.actionLink}>Connect</Text>
                                }
                              </TouchableOpacity>
                            )
                          })}
                        </View>
                      </View>
                    )
                  })()}
                </View>
              ) : (
                <TouchableOpacity style={styles.addBtn} onPress={() => setShowConnectionInvite(true)} activeOpacity={0.85}>
                  <Text style={styles.addBtnLabel}>Invite a Connection.</Text>
                </TouchableOpacity>
              )}
            </>
          )}

        </ScrollView>
      </KeyboardAvoidingView>

      <MemberDetailSheet
        visible={!!detailMember}
        onClose={() => setDetailMember(null)}
        member={detailMember}
        onJournalTap={handleJournalTap}
        onRemove={detailMember ? () => {
          const snap = detailMember
          setDetailMember(null)
          if (snap.role === 'co_author') {
            const full = coAuthors.find((m) => m.user_id === snap.user_id)
            if (full) confirmRemoveCoAuthor(full)
          } else {
            const full = connections.find((m) => m.user_id === snap.user_id)
            if (full) confirmRemoveConnection(full)
          }
        } : undefined}
      />
    </SafeAreaView>
  )
}

// ─── Journals I've joined — read-only member visibility ───────────────────────
function JoinedJournalsList({
  journals, expandedJournalId, members, isLoading, onToggle, onMemberTap,
}: {
  journals: { id: string; name: string }[]
  expandedJournalId: string | null
  members: Member[]
  isLoading: boolean
  onToggle: (journalId: string) => void
  onMemberTap: (member: Member) => void
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>Journals I've Joined</Text>
      {journals.map((j, i) => {
        const expanded = expandedJournalId === j.id
        return (
          <View key={j.id} style={i < journals.length - 1 ? styles.journalCheckRowBorder : undefined}>
            <TouchableOpacity
              style={styles.joinedJournalRow}
              onPress={() => onToggle(j.id)}
              activeOpacity={0.7}
            >
              <Text style={styles.joinedJournalName}>{j.name}</Text>
              <Ionicons
                name={expanded ? 'people' : 'people-outline'}
                size={18}
                color={expanded ? colors.ink : colors.inkTertiary}
              />
            </TouchableOpacity>
            {expanded && (
              <View style={styles.joinedMemberList}>
                {isLoading ? (
                  <ActivityIndicator size="small" color={colors.inkTertiary} style={{ marginVertical: 8 }} />
                ) : members.length === 0 ? (
                  <Text style={styles.joinedMemberEmpty}>No members found.</Text>
                ) : (
                  members.map((m) => {
                    const name = m.profiles?.display_name ?? 'Unknown'
                    const initial = name.charAt(0).toUpperCase()
                    const color = avatarColor(m.user_id)
                    const roleLabel = m.role === 'owner' ? 'OWNER' : 'CO-AUTHOR'
                    return (
                      <TouchableOpacity
                        key={m.user_id}
                        style={styles.joinedMemberRow}
                        onPress={() => onMemberTap(m)}
                        activeOpacity={0.7}
                      >
                        <View style={[styles.joinedAvatar, { backgroundColor: color }]}>
                          <Text style={styles.joinedAvatarInitial}>{initial}</Text>
                        </View>
                        <Text style={styles.joinedMemberName} numberOfLines={1}>{name}</Text>
                        <Text style={styles.memberRole}>{roleLabel}</Text>
                        <Ionicons name="chevron-forward" size={12} color={colors.border} />
                      </TouchableOpacity>
                    )
                  })
                )}
              </View>
            )}
          </View>
        )
      })}
    </View>
  )
}

// ─── Sticky swipeable row — content stays fixed, Remove slides in from right ──
const REMOVE_WIDTH = 80

function SwipeableRow({ onRemove, children }: { onRemove: () => void; children: React.ReactNode }) {
  const revealed = useRef(new Animated.Value(0)).current

  const panResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, { dx, dy }) =>
      Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8,
    onPanResponderMove: (_, { dx }) => {
      if (dx < 0) revealed.setValue(Math.min(-dx / REMOVE_WIDTH, 1))
    },
    onPanResponderRelease: (_, { dx }) => {
      Animated.spring(revealed, {
        toValue: dx < -(REMOVE_WIDTH / 2) ? 1 : 0,
        useNativeDriver: true,
      }).start()
    },
  })).current

  const translateX = revealed.interpolate({ inputRange: [0, 1], outputRange: [REMOVE_WIDTH, 0] })

  return (
    <View style={{ overflow: 'hidden' }} {...panResponder.panHandlers}>
      {children}
      <Animated.View style={[styles.swipeDeleteAction, {
        position: 'absolute', right: 0, top: 0, bottom: 0, width: REMOVE_WIDTH,
        transform: [{ translateX }],
      }]}>
        <TouchableOpacity
          style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}
          onPress={() => {
            Animated.spring(revealed, { toValue: 0, useNativeDriver: true }).start()
            onRemove()
          }}
          activeOpacity={0.85}
        >
          <Ionicons name="trash-outline" size={20} color="#FFF" />
        </TouchableOpacity>
      </Animated.View>
    </View>
  )
}

// ─── Shared member list component ─────────────────────────────────────────────
function MemberList({
  members, pendingInvites, onRemove, onResend, onCancelInvite, hideRoleLabel, readOnly, coAuthorJournalMap, onJournalTap, onTap, onConnect, alreadyConnectedIds, pendingConnectionIds, connectingUserId,
}: {
  members: Member[]
  pendingInvites: PendingInvite[]
  onRemove: (m: Member) => void
  onResend?: (i: PendingInvite) => void
  onCancelInvite: (i: PendingInvite) => void
  hideRoleLabel?: boolean
  readOnly?: boolean
  coAuthorJournalMap?: Record<string, { id: string; name: string }[]>
  onJournalTap?: (journalId: string) => void
  onTap?: (m: Member) => void
  onConnect?: (m: Member) => void
  alreadyConnectedIds?: Set<string>
  pendingConnectionIds?: Set<string>
  connectingUserId?: string | null
}) {
  return (
    <View style={styles.memberList}>
      {members.map((m, i) => {
        const name = m.profiles?.display_name ?? ''
        const initial = name.charAt(0).toUpperCase()
        const color = avatarColor(m.user_id)
        const photoUrl = m.profiles?.avatar_url
        const isOwner = m.role === 'owner'
        const last = i === members.length - 1 && pendingInvites.length === 0
        const coAuthorJournals = coAuthorJournalMap?.[m.user_id] ?? []
        const isAlsoCoAuthor = coAuthorJournals.length > 0
        const isPendingConnection = !!pendingConnectionIds?.has(m.user_id)
        const canConnect = !!onConnect && !isOwner && !alreadyConnectedIds?.has(m.user_id) && !isPendingConnection
        const isConnecting = connectingUserId === m.user_id

        const rowContent = (
          <View style={[styles.memberRow, !last && styles.memberRowBorder]}>
            {/* Tappable area: avatar + name only — separated from action button */}
            <TouchableOpacity
              style={styles.memberRowTap}
              onPress={onTap && !isOwner ? () => onTap(m) : undefined}
              activeOpacity={onTap && !isOwner ? 0.7 : 1}
            >
              <View style={[styles.avatar, { backgroundColor: color }]}>
                {photoUrl
                  ? <Image source={{ uri: photoUrl }} style={styles.avatarImage} contentFit="cover" />
                  : <Text style={styles.avatarInitial}>{initial}</Text>
                }
              </View>
              <View style={styles.memberInfo}>
                <Text style={styles.memberName} numberOfLines={1}>{name}</Text>
              </View>
              {onTap && !isOwner && !canConnect && !isPendingConnection && (
                <Ionicons name="chevron-forward" size={14} color={colors.border} />
              )}
            </TouchableOpacity>
            {isPendingConnection && (
              <Text style={styles.pendingConnectionLabel}>Pending</Text>
            )}
            {canConnect && (
              isConnecting
                ? <ActivityIndicator size="small" color={colors.inkTertiary} />
                : (
                  <TouchableOpacity
                    onPress={() => onConnect!(m)}
                    activeOpacity={0.7}
                    disabled={!!connectingUserId}
                  >
                    <Text style={styles.actionLink}>Add Connection</Text>
                  </TouchableOpacity>
                )
            )}
          </View>
        )

        if (isOwner || readOnly) return <View key={m.user_id}>{rowContent}</View>

        return (
          <SwipeableRow key={m.user_id} onRemove={() => onRemove(m)}>
            {rowContent}
          </SwipeableRow>
        )
      })}

      {pendingInvites.map((invite, i) => (
        <View key={invite.id} style={[styles.memberRow, i < pendingInvites.length - 1 && styles.memberRowBorder]}>
          <View style={styles.avatarGhost}>
            <Ionicons name="person-outline" size={14} color={colors.inkTertiary} />
          </View>
          <View style={styles.memberInfo}>
            <Text style={styles.memberName} numberOfLines={1}>{invite.email ?? 'Pending invite'}</Text>
            <Text style={styles.memberRole}>PENDING</Text>
          </View>
          <View style={styles.pendingActions}>
            {onResend !== undefined && invite.email && (
              <TouchableOpacity onPress={() => onResend(invite)} hitSlop={8} activeOpacity={0.7}>
                <Text style={styles.actionLink}>Resend</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => onCancelInvite(invite)} hitSlop={8} activeOpacity={0.7}>
              <Text style={[styles.actionLink, styles.actionLinkDestructive]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  navTitle: {
    fontFamily: fonts.meta,
    fontSize: 8,
    color: colors.inkTertiary,
    letterSpacing: 3,
    textTransform: 'uppercase',
  },

  toggle: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(26,26,22,0.08)',
  },
  toggleTab: {
    paddingTop: 9,
    paddingBottom: 8,
    borderTopWidth: 2,
    borderTopColor: 'transparent',
  },
  toggleTabActive: {
    borderTopColor: colors.ink,
  },
  toggleLabel: {
    fontFamily: fonts.ui,
    fontSize: 9,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  toggleLabelActive: { color: colors.ink },
  toggleLabelInactive: { color: colors.inkTertiary },

  content: {
    paddingTop: spacing.md,
    paddingBottom: 48,
    gap: 20,
  },

  loadingRow: { paddingVertical: 40, alignItems: 'center' },

  section: { gap: 10 },
  sectionLabel: {
    fontFamily: fonts.meta,
    fontSize: 8,
    color: colors.inkTertiary,
    letterSpacing: 3,
    textTransform: 'uppercase',
    paddingHorizontal: spacing.md,
  },

  memberList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    gap: 14,
    backgroundColor: colors.bg,
  },
  memberRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarImage: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  avatarInitial: {
    fontFamily: fonts.serif,
    fontSize: 14,
    color: colors.bg,
  },
  avatarGhost: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  memberRowTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  memberInfo: { flex: 1, gap: 2 },
  memberName: {
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.ink,
  },
  memberRole: {
    fontFamily: fonts.meta,
    fontSize: 8,
    color: colors.inkTertiary,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  memberRoleCoAuthor: {
    fontFamily: fonts.meta,
    fontSize: 8,
    color: colors.terracotta,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  coAuthorJournalLink: {
    fontFamily: fonts.ui,
    fontSize: 11,
    color: colors.inkSecondary,
    textDecorationLine: 'underline',
    marginTop: 1,
  },
  actionLink: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.inkTertiary,
    textDecorationLine: 'underline',
  },
  actionLinkDestructive: { color: '#C0392B' },
  pendingActions: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  swipeDeleteAction: {
    backgroundColor: '#C0392B',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  swipeDeleteLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 13,
    color: '#FFF',
    letterSpacing: 0.5,
  },

  emptyState: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: 32,
    paddingBottom: spacing.md,
  },
  emptyRule: {
    width: 28,
    height: 1.5,
    backgroundColor: colors.terracotta,
    marginBottom: 16,
  },
  emptyHeadline: {
    fontFamily: fonts.serif,
    fontSize: 23,
    color: colors.ink,
    textAlign: 'center',
    lineHeight: 33,
    marginBottom: 10,
  },
  emptySub: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.inkTertiary,
    textAlign: 'center',
    lineHeight: 21,
  },

  addBtn: {
    alignSelf: 'center',
    backgroundColor: colors.ink,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  addBtnLabel: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.bg,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },

  inviteBlock: {
    paddingHorizontal: spacing.md,
    gap: 14,
  },
  inviteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeBtn: {
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.inkTertiary,
    paddingLeft: 8,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  sendBtn: {
    backgroundColor: colors.ink,
    paddingVertical: 16,
    alignItems: 'center',
  },
  sendBtnDisabled: { opacity: 0.4 },
  sendBtnLabel: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.bg,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },

  journalCheckList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  journalCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    gap: 14,
  },
  journalCheckRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkboxChecked: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  checkmark: {
    fontFamily: fonts.uiBold,
    fontSize: 12,
    color: colors.bg,
    lineHeight: 14,
  },
  journalCheckLabel: {
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.ink,
    flex: 1,
  },

  journalSelectorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: spacing.md,
  },
  journalSelectorPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  journalSelectorPillActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  journalSelectorLabel: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.inkSecondary,
  },
  journalSelectorLabelActive: {
    color: colors.bg,
  },

  coAuthorNote: {
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  coAuthorNoteText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.inkTertiary,
    textAlign: 'center',
    lineHeight: 20,
  },
  joinedJournalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
  },
  joinedJournalName: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  joinedMemberList: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  joinedMemberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: spacing.sm,
  },
  joinedAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  joinedAvatarInitial: {
    fontFamily: fonts.uiBold,
    fontSize: 12,
    color: colors.bg,
  },
  joinedMemberName: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  joinedMemberEmpty: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.inkTertiary,
    paddingVertical: spacing.sm,
  },

  pendingConnectionLabel: {
    fontFamily: fonts.meta,
    fontSize: 8,
    color: colors.inkTertiary,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },

  suggestionBlock: { gap: 8 },
  suggestionLabel: {
    fontFamily: fonts.meta,
    fontSize: 8,
    color: colors.inkTertiary,
    letterSpacing: 3,
    textTransform: 'uppercase',
    paddingHorizontal: spacing.md,
  },
})
