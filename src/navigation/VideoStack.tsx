import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { VideoStackParamList } from "../types";
import { VideoHomeScreen } from "../screens/VideoHomeScreen";
import { VideoFolderScreen } from "../screens/VideoFolderScreen";

const Stack = createNativeStackNavigator<VideoStackParamList>();

export function VideoStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="VideoHome" component={VideoHomeScreen} />
      <Stack.Screen name="VideoFolder" component={VideoFolderScreen} />
    </Stack.Navigator>
  );
}
