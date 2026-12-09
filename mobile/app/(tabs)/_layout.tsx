import { Tabs } from "expo-router";
import { Text, View } from "react-native";
import { House, Refrigerator, ShoppingBasket, User, type LucideIcon } from "lucide-react-native";
import { CookTabButton } from "../../components/CookTabButton";
import { ContinueCookingBar } from "../../components/ContinueCookingBar";
import { fonts, icons, layout, role, text } from "../../lib/theme";

const ICON = 24;

function tabIcon(Icon: LucideIcon) {
  return ({ focused }: { focused: boolean }) => (
    <Icon size={ICON} strokeWidth={focused ? icons.strokeActive : icons.stroke} color={focused ? role.green : role.muted} />
  );
}

function tabLabel(label: string) {
  return ({ focused }: { focused: boolean }) => (
    <Text maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit style={[text.caption, { color: focused ? role.green : role.muted }, focused && { fontFamily: fonts.semibold }]}>
      {label}
    </Text>
  );
}

export default function TabLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: role.page,
            borderTopColor: role.line,
            borderTopWidth: 1,
            height: layout.tabBarHeight,
            paddingTop: 6,
            paddingHorizontal: 8,
          },
          tabBarItemStyle: { flex: 1, gap: 4 },
          sceneStyle: { backgroundColor: role.page },
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: tabIcon(House), tabBarLabel: tabLabel("Home") }} />
        <Tabs.Screen
          name="pantry"
          options={{ title: "My kitchen", tabBarIcon: tabIcon(Refrigerator), tabBarLabel: tabLabel("My kitchen") }}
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
          options={{ title: "My list", tabBarIcon: tabIcon(ShoppingBasket), tabBarLabel: tabLabel("My list") }}
        />
        <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: tabIcon(User), tabBarLabel: tabLabel("Profile") }} />
      </Tabs>
      {/* Shown above the tab bar while a recipe is mid-cook */}
      <ContinueCookingBar />
    </View>
  );
}
