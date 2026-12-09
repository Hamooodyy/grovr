import { Tabs } from "expo-router";
import { View, StyleSheet } from "react-native";
import { Home, ShoppingCart, Leaf, User } from "lucide-react-native";
import { CookTabButton } from "../../components/CookTabButton";
import { ContinueCookingBar } from "../../components/ContinueCookingBar";
import { colors, fonts, layout } from "../../lib/theme";

const ICON_SIZE = 23;
const STROKE = 2.75;
const ACTIVE = colors.cta[800];
const INACTIVE = colors.neutral[600];

export default function TabLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: ACTIVE,
          tabBarInactiveTintColor: INACTIVE,
          tabBarLabelStyle: {
            fontFamily: fonts.bodySemiBold,
            fontSize: 11,
            lineHeight: 13,
          },
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.divider,
            borderTopWidth: 1,
            paddingTop: 10,
            paddingBottom: 30,
            height: layout.tabBarHeight,
          },
          tabBarItemStyle: {
            flex: 1,
          },
          headerShown: false,
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Home",
            tabBarIcon: ({ focused }) => (
              <View style={focused ? styles.activePill : undefined}>
                <Home size={ICON_SIZE} strokeWidth={STROKE} color={focused ? ACTIVE : INACTIVE} />
              </View>
            ),
          }}
        />
        <Tabs.Screen
          name="pantry"
          options={{
            title: "My kitchen",
            tabBarIcon: ({ focused }) => (
              <View style={focused ? styles.activePill : undefined}>
                <Leaf size={ICON_SIZE} strokeWidth={STROKE} color={focused ? ACTIVE : INACTIVE} />
              </View>
            ),
          }}
        />
        <Tabs.Screen
          name="recipes"
          options={{
            title: "Cook",
            tabBarButton: (props) => <CookTabButton {...props} />,
          }}
        />
        <Tabs.Screen
          name="shop"
          options={{
            title: "My list",
            tabBarIcon: ({ focused }) => (
              <View style={focused ? styles.activePill : undefined}>
                <ShoppingCart size={ICON_SIZE} strokeWidth={STROKE} color={focused ? ACTIVE : INACTIVE} />
              </View>
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: "Profile",
            tabBarIcon: ({ focused }) => (
              <View style={focused ? styles.activePill : undefined}>
                <User size={ICON_SIZE} strokeWidth={STROKE} color={focused ? ACTIVE : INACTIVE} />
              </View>
            ),
          }}
        />
      </Tabs>
      {/* Shown above the tab bar while a recipe is mid-cook */}
      <ContinueCookingBar />
    </View>
  );
}

const styles = StyleSheet.create({
  activePill: {
    backgroundColor: colors.cta[200],
    borderRadius: 20,
    width: 44,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
});
