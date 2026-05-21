import { useEffect, useState } from 'react'
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { invitationsService } from '@/services/invitations.service'
import { useAuthStore } from '@/store/auth.store'
import { useJournalStore } from '@/store/journal.store'
import { journalService } from '@/services/journal.service'
import { Button } from '@/components/ui/Button'
import { colors, fonts, spacing } from '@/lib/theme'

export default function InviteScreen() {
  const { token, role: roleParam } = useLocalSearchParams<{ token: string; role?: string }>()
  const { session, user, setPendingInviteToken } = useAuthStore()
  const { setMemberJournals, setActiveSharedJournalId, setFeedMode } = useJournalStore()
  const router = useRouter()
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [role, setRole] = useState<'co_author' | 'connection' | null>(null)
  const [acceptedJournalId, setAcceptedJournalId] = useState<string | null>(null)

  useEffect(() => {
    if (!session) {
      setPendingInviteToken(token)
      router.replace('/(auth)/login')
      return
    }
    if (!token) {
      setErrorMessage('Invalid invitation link.')
      setStatus('error')
      return
    }
    acceptInvite()
  }, [session, token])

  async function acceptInvite() {
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Request timed out. Please try again.')), 15000)
    )
    try {
      const result = await Promise.race([invitationsService.acceptInvitation(token), timeout])
      setRole((result?.role as 'co_author' | 'connection') ?? null)
      setAcceptedJournalId(result?.journal_id ?? null)
      setPendingInviteToken(null)
      if (user) {
        journalService.getMemberJournals(user.id).then(setMemberJournals).catch(() => { })
      }
      setStatus('success')
    } catch {
      const friendlyMessage = roleParam === 'co_author'
        ? 'This invite to become a co-author is no longer valid.'
        : 'This invite to become a connection is no longer valid.'
      setErrorMessage(friendlyMessage)
      setStatus('error')
    }
  }

  if (status === 'loading') {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={colors.ink} />
        <Text style={styles.body}>Accepting invitation…</Text>
      </View>
    )
  }

  if (status === 'error') {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Invite Unavailable</Text>
        <Text style={styles.body}>{errorMessage}</Text>
        <Button label="Go Home" onPress={() => router.replace('/(app)/feed')} />
      </View>
    )
  }

  const isConnection = role === 'connection'

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{isConnection ? "You're connected." : "You're in."}</Text>
      <Text style={styles.body}>
        {isConnection
          ? "You will be able to see entries they choose to share with you, and they can see your shared entries too."
          : "You can now write and share entries in the journal together."}
      </Text>
      <Button
        label={isConnection ? 'Go to Feed' : 'View Journal'}
        onPress={() => {
          if (!isConnection && acceptedJournalId) {
            setActiveSharedJournalId(acceptedJournalId)
            setFeedMode('shared')
          }
          router.replace(isConnection ? '/(app)/social' : '/(app)/feed')
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
    backgroundColor: colors.bg,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.ink,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 24,
  },
})
