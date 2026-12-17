import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.jamcric.app",
  appName: "JamCric",
  webDir: "out",
  server: {
    url: "https://jamcric-1aqz.vercel.app",
    cleartext: false,
  },
  plugins: {
    StatusBar: {
      backgroundColor: "#061447",
    },
    SplashScreen: {
      backgroundColor: "#061447",
    },
  },
};

export default config;
