# Veggie Link

Veggie Link is an offline puzzle game for Windows and Android. Match identical fruits and vegetables to clear the board. A path can turn at most twice, travel through empty spaces and go around the outer edge.

Choose **Casual** for an untimed round or **Timed** to play through increasingly difficult levels. Each pair earns 100 points. Finish a timed level to earn five more points for each full second left on the clock.

Use **Hint** to see a possible match or **Shuffle** to rearrange the remaining tiles. Both are free. The game saves progress on the device. Choose **Continue** to pick up a saved round.

## Run the web app

Use Node.js 24 and npm. From the repository root, run the following commands.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. The English interface uses system fonts and bundled illustrations. The game needs no network connection once loaded.

## Build and test

| Command | Result |
| --- | --- |
| `npm run build` | Type-check the app and build the web client in `dist/`. |
| `npm test` | Test the game engine and saved games. |
| `npm run test:assets` | Check sprite extraction, transparency and platform icons. |
| `npm run test:e2e` | Run the desktop and mobile browser tests with Playwright Chromium. |
| `npm run check` | Run all four commands in order. |

Install Chromium with `npx playwright install chromium` before the first browser test.

## Package the native apps

The Bash build scripts use Rust and Tauri 2. Both write versioned releases to `artifacts/`.

- **Windows**. Configure cargo-xwin, LLVM and the Rust target `x86_64-pc-windows-msvc`. Run `npm run build:windows` to produce a standalone executable. Windows requires WebView2.
- **Android**. Use JDK 21, Android SDK 36, NDK 28.2.13676358 and the Rust targets `aarch64-linux-android` and `x86_64-linux-android`. The SDK setup script is `scripts/setup-android-sdk.sh`. Run `npm run build:android` to build and sign the APK.

The Android build creates a signing key and password under `.secrets/` on first use. Back up both files securely. Updates require the same key.

See [Game design](docs/design.md) for board sizing, progression and save behavior.
