
import { Tabs, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useAuthSession } from '../../context/AuthContext';
import { theme } from '../../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const colors = theme.colors;

type ProtectedTabPath =
  | '/favorites'
  | '/add'
  | '/chats'
  | '/profile'
  | '/my-listings';

export default function TabLayout() {
  const router = useRouter();
  const { session } = useAuthSession();
  const insets = useSafeAreaInsets();

  // Redirect unauthenticated users before switching tabs.
  const requireAuthentication = (destination: ProtectedTabPath) => ({
    tabPress: (event: { preventDefault: () => void }) => {
      if (!session) {
        event.preventDefault();

        router.push({
          pathname: '/login',
          params: { from: destination },
        });
      }
    },
  });

  return (
    <Tabs
      screenOptions={{
        headerShown: false,

        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.secondary,

        tabBarShowLabel: true,
        tabBarHideOnKeyboard: true,

        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
          marginTop: 3,
        },

        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.outlineVariant,
          borderTopWidth: 1,
          height: 64 + insets.bottom,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 8),
        },

        tabBarIconStyle: {
          marginTop: 1,
        },

        tabBarItemStyle: {
          minHeight: 56,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Explore',
          tabBarLabel: 'Explore',
          tabBarAccessibilityLabel: 'Explore properties',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'search' : 'search-outline'}
              size={size}
              color={typeof color === 'number' ? colors.primary : color ?? colors.primary}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="favorites"
        listeners={requireAuthentication('/favorites')}
        options={{
          title: 'Saved',
          tabBarLabel: 'Saved',
          tabBarAccessibilityLabel: 'Saved properties',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'heart' : 'heart-outline'}
              size={size}
              color={typeof color === 'number' ? colors.primary : color ?? colors.primary}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="add"
        listeners={requireAuthentication('/add')}
        options={{
          title: 'Add listing',
          tabBarLabel: 'Add',
          tabBarAccessibilityLabel: 'Add a property listing',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'add-circle' : 'add-circle-outline'}
              size={size + 3}
              color={typeof color === 'number' ? colors.primary : color ?? colors.primary}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="chats"
        listeners={requireAuthentication('/chats')}
        options={{
          title: 'Inbox',
          tabBarLabel: 'Inbox',
          tabBarAccessibilityLabel: 'Inbox conversations',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'chatbubbles' : 'chatbubbles-outline'}
              size={size}
              color={typeof color === 'number' ? colors.primary : color ?? colors.primary}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        listeners={requireAuthentication('/profile')}
        options={{
          title: 'Profile',
          tabBarLabel: 'Profile',
          tabBarAccessibilityLabel: 'Your profile and account settings',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'person' : 'person-outline'}
              size={size}
              color={typeof color === 'number' ? colors.primary : color ?? colors.primary}
            />
          ),
        }}
      />
    </Tabs>
  );
}