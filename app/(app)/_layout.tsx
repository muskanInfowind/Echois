import { Tabs } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { OfflineBanner } from '@/components/OfflineBanner'
import { colors } from '@/lib/theme'

export default function AppLayout() {
  const insets = useSafeAreaInsets()
  const dynamicTabBarHeight = 60 + insets.bottom
  const dynamicTabBarPaddingBottom = insets.bottom > 0 ? insets.bottom : 8

  return (
    <View style={{ flex: 1 }}>
      <OfflineBanner />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: [
            styles.tabBar,
            {
              height: dynamicTabBarHeight,
              paddingBottom: dynamicTabBarPaddingBottom,
            },
          ],
          tabBarActiveTintColor: colors.ink,
          tabBarInactiveTintColor: colors.inkTertiary,
          tabBarShowLabel: false,
          // @ts-expect-error — sceneContainerStyle is valid at runtime but missing from the BottomTabNavigationOptions type definition in this RN version
          sceneContainerStyle: { backgroundColor: colors.bg },
        }}
      >
      <Tabs.Screen
        name="feed"
        options={{
          title: 'Story',
          tabBarIcon: ({ focused, color }) => (
            <Ionicons name={focused ? 'book' : 'book-outline'} size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="social"
        options={{
          title: 'Social',
          tabBarIcon: ({ focused, color }) => (
            <Ionicons name={focused ? 'people' : 'people-outline'} size={23} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="create"
        options={{
          title: '',
          tabBarIcon: ({ focused }) => (
            <View
              style={[styles.createButton, { backgroundColor: focused ? '#AAAAAA' : colors.terracotta }]}
              accessibilityRole="button"
              accessibilityLabel="Create new entry"
            >
              <View style={styles.plusHorizontal} />
              <View style={styles.plusVertical} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="shelf"
        options={{
          title: 'Shelf',
          tabBarIcon: ({ focused, color }) => (
            <Ionicons name={focused ? 'layers' : 'layers-outline'} size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused, color }) => (
            <Ionicons name={focused ? 'person-circle' : 'person-circle-outline'} size={26} color={color} />
          ),
        }}
        listeners={({ navigation }) => ({
          tabPress: (e) => {
            e.preventDefault()
            navigation.navigate('profile' as never, { screen: 'index' } as never)
          },
        })}
      />
      <Tabs.Screen name="shelf/[id]" options={{ href: null }} />
    </Tabs>
    </View>
  )
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.bg,
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    height: 60,
    paddingBottom: 8,
    paddingTop: 6,
  },
  createButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusHorizontal: {
    position: 'absolute',
    width: 12,
    height: 1.5,
    backgroundColor: colors.bg,
  },
  plusVertical: {
    position: 'absolute',
    width: 1.5,
    height: 12,
    backgroundColor: colors.bg,
  },
})
