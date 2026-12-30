import { Tabs } from "expo-router";
import { useFreshOnFocus } from "../../../src/data/fresh-on-focus";
import { TAB_ROUTES } from "../../../src/nav/routes";
import { TabIcon, TabLabel } from "../../../src/nav/TabIcon";
import { useTheme } from "../../../src/theme/ThemeProvider";

/** The web BottomNav as native tabs. A visited tab stays mounted, so going back to it is instant and keeps its scroll. */
export default function TabsLayout() {
  const { glass, colors } = useTheme();
  const screenListeners = useFreshOnFocus();
  return (
    <Tabs
      screenListeners={screenListeners}
      backBehavior="initialRoute"
      // the app frame (SafeTop) already leaves room for the system bars
      safeAreaInsets={{ top: 0, bottom: 0, left: 0, right: 0 }}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: { height: 60, backgroundColor: glass.bar, borderTopColor: colors.line, borderTopWidth: 1, elevation: 0 },
        tabBarItemStyle: { paddingTop: 4 },
      }}
    >
      {TAB_ROUTES.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ focused }) => <TabIcon name={icon} focused={focused} />,
            tabBarLabel: ({ focused }) => <TabLabel title={title} focused={focused} />,
          }}
        />
      ))}
    </Tabs>
  );
}
