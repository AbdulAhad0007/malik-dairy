import React from 'react';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useTranslation } from 'react-i18next';
import {
  Home,
  ShoppingBag,
  CreditCard,
  User,
  LayoutDashboard,
  Users,
  Menu,
  Truck,
} from 'lucide-react-native';

import { useTheme } from '../theme/ThemeProvider';
import { useAuthStore } from '../store/useAuthStore';
import { SplashScreen } from '../screens/auth/SplashScreen';
import { LoginScreen } from '../screens/auth/LoginScreen';

import { CustomerHomeScreen } from '../screens/customer/CustomerHomeScreen';
import { CustomerOrdersScreen } from '../screens/customer/CustomerOrdersScreen';
import { CustomerPaymentsScreen } from '../screens/customer/CustomerPaymentsScreen';
import { CustomerProfileScreen } from '../screens/customer/CustomerProfileScreen';
import { PlaceOrderScreen } from '../screens/customer/PlaceOrderScreen';
import { CustomerLiveTrackingScreen } from '../screens/customer/CustomerLiveTrackingScreen';
import { BulkMilkRequestScreen } from '../screens/customer/BulkMilkRequestScreen';
import { SavedAddressesScreen } from '../screens/customer/SavedAddressesScreen';

import { AdminDashboardScreen } from '../screens/admin/AdminDashboardScreen';
import { AdminOrdersScreen } from '../screens/admin/AdminOrdersScreen';
import { AdminCustomersScreen } from '../screens/admin/AdminCustomersScreen';
import { AdminMoreScreen } from '../screens/admin/AdminMoreScreen';
import { AdminLiveMapScreen } from '../screens/admin/AdminLiveMapScreen';
import { AdminInventoryProductsScreen } from '../screens/admin/AdminInventoryProductsScreen';
import { AdminBulkRequestsScreen } from '../screens/admin/AdminBulkRequestsScreen';
import { SuperAdminControlScreen } from '../screens/admin/SuperAdminControlScreen';

import { PartnerDashboardScreen } from '../screens/partner/PartnerDashboardScreen';
import { NotificationsScreen } from '../screens/common/NotificationsScreen';

const Stack = createNativeStackNavigator();
const CustomerTab = createBottomTabNavigator();
const AdminTab = createBottomTabNavigator();
const PartnerTab = createBottomTabNavigator();

function CustomerTabs() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <CustomerTab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.tabBar, borderTopColor: colors.border },
      }}
    >
      <CustomerTab.Screen
        name="CustomerHome"
        component={CustomerHomeScreen}
        options={{ tabBarLabel: t('tabs.home'), tabBarIcon: ({ color, size }) => <Home color={color} size={size} /> }}
      />
      <CustomerTab.Screen
        name="CustomerOrders"
        component={CustomerOrdersScreen}
        options={{ tabBarLabel: t('tabs.orders'), tabBarIcon: ({ color, size }) => <ShoppingBag color={color} size={size} /> }}
      />
      <CustomerTab.Screen
        name="CustomerPayments"
        component={CustomerPaymentsScreen}
        options={{ tabBarLabel: t('tabs.payments'), tabBarIcon: ({ color, size }) => <CreditCard color={color} size={size} /> }}
      />
      <CustomerTab.Screen
        name="CustomerProfile"
        component={CustomerProfileScreen}
        options={{ tabBarLabel: t('tabs.profile'), tabBarIcon: ({ color, size }) => <User color={color} size={size} /> }}
      />
    </CustomerTab.Navigator>
  );
}

function AdminTabs() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <AdminTab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.tabBar, borderTopColor: colors.border },
      }}
    >
      <AdminTab.Screen
        name="AdminDashboard"
        component={AdminDashboardScreen}
        options={{ tabBarLabel: t('tabs.dashboard'), tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={size} /> }}
      />
      <AdminTab.Screen
        name="AdminOrders"
        component={AdminOrdersScreen}
        options={{ tabBarLabel: t('tabs.orders'), tabBarIcon: ({ color, size }) => <ShoppingBag color={color} size={size} /> }}
      />
      <AdminTab.Screen
        name="AdminCustomers"
        component={AdminCustomersScreen}
        options={{ tabBarLabel: t('tabs.customers'), tabBarIcon: ({ color, size }) => <Users color={color} size={size} /> }}
      />
      <AdminTab.Screen
        name="AdminMore"
        component={AdminMoreScreen}
        options={{ tabBarLabel: t('tabs.more'), tabBarIcon: ({ color, size }) => <Menu color={color} size={size} /> }}
      />
    </AdminTab.Navigator>
  );
}

function PartnerTabs() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <PartnerTab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.tabBar, borderTopColor: colors.border },
      }}
    >
      <PartnerTab.Screen
        name="PartnerHome"
        component={PartnerDashboardScreen}
        options={{ tabBarLabel: t('tabs.deliveries'), tabBarIcon: ({ color, size }) => <Truck color={color} size={size} /> }}
      />
      <PartnerTab.Screen
        name="PartnerProfile"
        component={CustomerProfileScreen}
        options={{ tabBarLabel: t('tabs.profile'), tabBarIcon: ({ color, size }) => <User color={color} size={size} /> }}
      />
    </PartnerTab.Navigator>
  );
}

export const RootNavigator: React.FC = () => {
  const { isDark, colors } = useTheme();
  const { isInitialized, session, activeMode } = useAuthStore();

  if (!isInitialized) {
    return <SplashScreen />;
  }

  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      primary: colors.primary,
    },
  };

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          headerTintColor: colors.text,
          headerStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          headerTitleStyle: { fontWeight: '700', fontSize: 17, color: colors.text },
        }}
      >
        {!session ? (
          <Stack.Screen name="Login" component={LoginScreen} />
        ) : activeMode === 'admin' ? (
          <>
            <Stack.Screen name="AdminRoot" component={AdminTabs} />
            <Stack.Screen name="AdminLiveMap" component={AdminLiveMapScreen} options={{ headerShown: true, title: 'Live Delivery Map' }} />
            <Stack.Screen name="AdminInventoryProducts" component={AdminInventoryProductsScreen} options={{ headerShown: true, title: 'Products & Inventory' }} />
            <Stack.Screen name="AdminBulkRequests" component={AdminBulkRequestsScreen} options={{ headerShown: true, title: 'Bulk Milk Requests' }} />
            <Stack.Screen name="SuperAdminControl" component={SuperAdminControlScreen} options={{ headerShown: true, title: 'Super Admin Control' }} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ headerShown: true, title: 'Notifications' }} />
          </>
        ) : activeMode === 'delivery_partner' ? (
          <>
            <Stack.Screen name="PartnerRoot" component={PartnerTabs} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ headerShown: true, title: 'Notifications' }} />
          </>
        ) : (
          <>
            <Stack.Screen name="CustomerRoot" component={CustomerTabs} />
            <Stack.Screen name="PlaceOrder" component={PlaceOrderScreen} options={{ headerShown: true, title: 'Place Milk Order' }} />
            <Stack.Screen name="BulkMilkRequest" component={BulkMilkRequestScreen} options={{ headerShown: true, title: 'Request Bulk Milk' }} />
            <Stack.Screen name="SavedAddresses" component={SavedAddressesScreen} options={{ headerShown: true, title: 'Saved Addresses' }} />
            <Stack.Screen name="CustomerLiveTracking" component={CustomerLiveTrackingScreen} options={{ headerShown: true, title: 'Live Delivery Tracking' }} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ headerShown: true, title: 'Notifications' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};
