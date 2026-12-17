import { Alert, Platform } from "react-native";
import * as IntentLauncher from "expo-intent-launcher";

const PACKAGE = "team.murdas.oluwaa";

/**
 * Opens the phone's own equalizer / sound-effects panel (Dolby Atmos, Samsung
 * "Sound quality and effects", etc.). Those effects apply to everything the
 * phone plays, which is how Android is designed to work — an app can't
 * add its own studio-quality EQ on top of the system player.
 */
export async function openSystemEqualizer(): Promise<void> {
  if (Platform.OS !== "android") {
    Alert.alert("Sound settings", "Open Settings → Music → EQ on your iPhone to adjust the equalizer.");
    return;
  }
  try {
    await IntentLauncher.startActivityAsync("android.media.action.DISPLAY_AUDIO_EFFECT_CONTROL_PANEL", {
      extra: {
        "android.media.extra.AUDIO_SESSION": 0,
        "android.media.extra.PACKAGE_NAME": PACKAGE,
        "android.media.extra.CONTENT_TYPE": 0, // music
      },
    });
    return;
  } catch {
    /* no equalizer app registered — fall through to the sound settings page */
  }
  try {
    await IntentLauncher.startActivityAsync("android.settings.SOUND_SETTINGS");
  } catch {
    Alert.alert(
      "Sound settings",
      "Open your phone's Settings → Sounds and vibration → Sound quality and effects."
    );
  }
}
