const { withAndroidManifest } = require("expo/config-plugins");

/**
 * Android's picture-in-picture guide asks the activity to handle the window
 * resizing itself (screenSize / smallestScreenSize / screenLayout /
 * orientation). Otherwise the system may restart the activity when the video
 * shrinks into the pop-out window, which would interrupt playback.
 */
module.exports = function withPictureInPictureConfig(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    const activity = app?.activity?.find((a) => a.$["android:name"] === ".MainActivity");
    if (activity) {
      const handled = (activity.$["android:configChanges"] || "").split("|").filter(Boolean);
      for (const change of ["smallestScreenSize", "screenSize", "screenLayout", "orientation"]) {
        if (!handled.includes(change)) handled.push(change);
      }
      activity.$["android:configChanges"] = handled.join("|");
    }
    return cfg;
  });
};
