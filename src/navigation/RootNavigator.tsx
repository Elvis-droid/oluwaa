import React from "react";
import { NavigationContainer, DarkTheme } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import Ionicons from "@expo/vector-icons/Ionicons";
import { RootStackParamList, RootTabParamList } from "../types";
import { MusicStack } from "./MusicStack";
import { VideoStack } from "./VideoStack";
import { MeScreen } from "../screens/MeScreen";
import { VideoPlayerScreen } from "../screens/VideoPlayerScreen";
import { colors } from "../theme/colors";

const Tab = createBottomTabNavigator<RootTabParamList>();
const Root = createNativeStackNavigator<RootStackParamList>();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.bg,
    card: colors.bgElevated,
    text: colors.textPrimary,
    border: colors.hairline,
  },
};

function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brandBright,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.bgElevated, borderTopColor: colors.hairline },
      }}
    >
      <Tab.Screen
        name="MusicStack"
        component={MusicStack}
        options={{
          title: "Music",
          tabBarIcon: ({ color, size }) => <Ionicons name="musical-notes" color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="VideoStack"
        component={VideoStack}
        options={{
          title: "Video",
          tabBarIcon: ({ color, size }) => <Ionicons name="videocam" color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Me"
        component={MeScreen}
        options={{
          title: "Me",
          tabBarIcon: ({ color, size }) => <Ionicons name="person" color={color} size={size} />,
        }}
      />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  return (
    <NavigationContainer theme={navTheme}>
      <Root.Navigator screenOptions={{ headerShown: false }}>
        <Root.Screen name="Tabs" component={Tabs} />
        {/* Above the tabs so the player is truly full-screen and can rotate. */}
        <Root.Screen
          name="VideoPlayer"
          component={VideoPlayerScreen}
          options={{ animation: "fade", gestureEnabled: false }}
        />
      </Root.Navigator>
    </NavigationContainer>
  );
}
