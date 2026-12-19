import { useState, useCallback } from "react";
import toast from "react-hot-toast";
import { getRingtoneSourceInfo, getDialToneSourceInfo, setRingtoneSource, setDialToneSource, DEFAULT_RINGTONE_URL, resetRingtoneSource, resetDialToneSource, startRingtone, stopAllCallSounds, startDialTone } from "../lib/callSounds";
import { SaveFileFromURL } from "../platform/bridge";
import { UploadResponse } from "../types";

type CallTonesOptions = {
  uploadFile: (file: File) => Promise<UploadResponse>;
};

/** Custom ringtone and dial tone settings. */
export function useCallTones({
  uploadFile,
}: CallTonesOptions) {
  const [ringtoneUrl, setRingtoneUrl] = useState(
    () => getRingtoneSourceInfo().url,
  );
  const [ringtoneLabel, setRingtoneLabel] = useState(
    () => getRingtoneSourceInfo().label,
  );
  const [dialToneUrl, setDialToneUrl] = useState(
    () => getDialToneSourceInfo().url,
  );
  const [dialToneLabel, setDialToneLabel] = useState(
    () => getDialToneSourceInfo().label,
  );
  const [ringtoneUploading, setRingtoneUploading] = useState(false);
  const [dialToneUploading, setDialToneUploading] = useState(false);

  const applyRingtoneSource = useCallback(
    (sourceUrl: string, label: string) => {
      const safeUrl = setRingtoneSource(sourceUrl, label);
      setRingtoneUrl(safeUrl);
      setRingtoneLabel(label);
      toast.success("Qo'ng'iroq ovozi qo'yildi");
    },
    [],
  );

  const applyDialToneSource = useCallback(
    (sourceUrl: string, label: string) => {
      const safeUrl = setDialToneSource(sourceUrl, label);
      setDialToneUrl(safeUrl);
      setDialToneLabel(label);
      toast.success("Chiquvchi qo'ng'iroq ovozi qo'yildi");
    },
    [],
  );

  const useServerRingtone = useCallback(async () => {
    await SaveFileFromURL(DEFAULT_RINGTONE_URL, "ringtone.mp3");
    applyRingtoneSource(DEFAULT_RINGTONE_URL, "Serverdagi ovoz");
  }, [applyRingtoneSource]);

  const resetCustomRingtone = useCallback(() => {
    resetRingtoneSource();
    setRingtoneUrl(DEFAULT_RINGTONE_URL);
    setRingtoneLabel("Serverdagi ovoz");
    toast.success("Serverdagi qo'ng'iroq ovozi qaytarildi");
  }, []);

  const resetCustomDialTone = useCallback(() => {
    resetDialToneSource();
    setDialToneUrl("");
    setDialToneLabel("Standart ovoz");
    toast.success("Standart chiquvchi ovoz qaytarildi");
  }, []);

  const handleRingtoneUpload = async (file: File) => {
    if (!file.type.startsWith("audio/")) {
      toast.error("Audio fayl tanlang");
      return;
    }
    setRingtoneUploading(true);
    try {
      const uploaded = await uploadFile(file);
      applyRingtoneSource(uploaded.url, uploaded.fileName || file.name);
    } catch (error) {
      console.error("Ringtone upload failed:", error);
      toast.error("Qo'ng'iroq ovozini yuklab bo'lmadi");
    } finally {
      setRingtoneUploading(false);
    }
  };

  const handleDialToneUpload = async (file: File) => {
    if (!file.type.startsWith("audio/")) {
      toast.error("Audio fayl tanlang");
      return;
    }
    setDialToneUploading(true);
    try {
      const uploaded = await uploadFile(file);
      applyDialToneSource(uploaded.url, uploaded.fileName || file.name);
    } catch (error) {
      console.error("Dial tone upload failed:", error);
      toast.error("Chiquvchi ovozni yuklab bo'lmadi");
    } finally {
      setDialToneUploading(false);
    }
  };

  const previewRingtone = useCallback(() => {
    startRingtone(ringtoneUrl);
    window.setTimeout(() => stopAllCallSounds(), 5000);
  }, [ringtoneUrl]);

  const previewDialTone = useCallback(() => {
    startDialTone(dialToneUrl);
    window.setTimeout(() => stopAllCallSounds(), 5000);
  }, [dialToneUrl]);

  return {
    ringtoneUrl,
    ringtoneLabel,
    dialToneUrl,
    dialToneLabel,
    ringtoneUploading,
    dialToneUploading,
    useServerRingtone,
    resetCustomRingtone,
    resetCustomDialTone,
    handleRingtoneUpload,
    handleDialToneUpload,
    previewRingtone,
    previewDialTone,
  };
}
