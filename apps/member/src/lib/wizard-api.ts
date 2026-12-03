import { type Language, photoProblem } from "@kingdom-connect/shared";
import * as ImagePicker from "expo-image-picker";
import type { WizardApi } from "../components/registration-wizard";
import {
  accessToken,
  districtOptions,
  regionOptions,
  saveDraft,
  sectorOptions,
  uploadPhoto,
} from "./registration";
import { checkPhoto, preparePhotoChecks } from "./photo-checks/run";
import { registrationClient } from "./supabase";

export function wizardApi(language: Language): WizardApi {
  return {
    saveDraft,
    saveIdentity: async (identity) =>
      registrationClient.saveIdentity(await accessToken(), identity),
    submit: async () => registrationClient.submit(await accessToken()),
    preparePhotoChecks,
    pickAndUploadPhoto: async (kind, onChecking) => {
      let picked: ImagePicker.ImagePickerResult;
      try {
        picked = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.7,
        });
      } catch {
        return "unreadable";
      }
      const asset = picked.canceled ? null : picked.assets[0];
      if (!asset) return "cancelled";
      const before = photoProblem({ mimeType: asset.mimeType, size: asset.fileSize });
      if (before) return before;
      let blob: Blob;
      try {
        blob = await (await fetch(asset.uri)).blob();
      } catch {
        return "unreadable";
      }
      const problem = photoProblem({ mimeType: blob.type, size: blob.size });
      if (problem) return problem;
      onChecking?.();
      const check = await checkPhoto(kind, blob);
      if (check.result === "failed") return `check_${check.problem}`;
      const uploaded = await uploadPhoto(kind, blob);
      return uploaded === "uploaded" && check.result === "skipped"
        ? "uploaded_unchecked"
        : uploaded;
    },
    regions: () => regionOptions(language),
    districts: (regionId) => districtOptions(regionId, language),
    sectors: () => sectorOptions(language),
  };
}
