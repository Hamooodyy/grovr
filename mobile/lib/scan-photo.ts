/**
 * Taking or choosing a kitchen photo, and shrinking it before upload.
 * The photo only lives on the phone and in the one scan request; nothing is stored.
 */

import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Alert, Linking } from "react-native";

// Longest side sent to the server: sharp enough to read labels, small enough to upload quickly
const MAX_EDGE = 1536;
const JPEG_QUALITY = 0.7;

export type PhotoSource = "camera" | "library";

export interface PickedPhoto {
  uri: string;
  width: number;
  height: number;
}

/**
 * Opens the camera or photo library. Returns null if the user cancels
 * or turns down camera access (they're offered a shortcut to Settings).
 */
export async function pickPhoto(source: PhotoSource): Promise<PickedPhoto | null> {
  let result: ImagePicker.ImagePickerResult;
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Camera access needed",
        "To scan your kitchen, allow Grovr to use your camera in Settings. You can also choose a photo from your library.",
        [
          { text: "Not now", style: "cancel" },
          { text: "Open Settings", onPress: () => Linking.openSettings() },
        ]
      );
      return null;
    }
    result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 });
  } else {
    // No permission prompt needed for picking a single image on iOS
    result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
  }

  if (result.canceled || result.assets.length === 0) return null;
  const { uri, width, height } = result.assets[0];
  return { uri, width, height };
}

/** Shrinks the photo (never enlarges it) and returns it as base64 JPEG for upload. */
export async function preparePhoto(photo: PickedPhoto): Promise<string> {
  const context = ImageManipulator.manipulate(photo.uri);
  if (Math.max(photo.width, photo.height) > MAX_EDGE) {
    context.resize(photo.width >= photo.height ? { width: MAX_EDGE } : { height: MAX_EDGE });
  }
  try {
    const rendered = await context.renderAsync();
    try {
      const saved = await rendered.saveAsync({
        format: SaveFormat.JPEG,
        compress: JPEG_QUALITY,
        base64: true,
      });
      if (!saved.base64) throw new Error("Could not read the photo");
      return saved.base64;
    } finally {
      rendered.release();
    }
  } finally {
    context.release();
  }
}
