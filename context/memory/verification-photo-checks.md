# Verification photo checks on the device

Researched 2 Dec 2026 for [#407](https://github.com/clainkavit/kingdom-connect/issues/407).

- The member app is Expo SDK 58 and has no development build yet (no `eas.json`, no `expo-dev-client`). `expo-face-detector` is gone from current Expo.
- iPhone and Android: Google ML Kit face and text detection on the device, through Infinite Red's `react-native-mlkit` Expo modules. These need a development build; they do not run in Expo Go.
- Browser: MediaPipe's face detector (`@mediapipe/tasks-vision`) runs in the page. Text detection in the browser needs something heavier, such as Tesseract (several MB).
- Too dark and too blurry can be measured from the photo's pixels (average brightness, variance of a Laplacian filter) on every platform.
- Not checked yet: bundle size and load time of MediaPipe on the member web app (see [member-web-speed.md](member-web-speed.md)).
