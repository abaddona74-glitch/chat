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
      toast.success("Ringtone applied");
    },
    [],
  );

  const applyDialToneSource = useCallback(
    (sourceUrl: string, label: string) => {
      const safeUrl = setDialToneSource(sourceUrl, label);
      setDialToneUrl(safeUrl);
      setDialToneLabel(label);
      toast.success("Outgoing tone applied");
    },
    [],
  );

  const useServerRingtone = useCallback(async () => {
    await SaveFileFromURL(DEFAULT_RINGTONE_URL, "ringtone.mp3");
    applyRingtoneSource(DEFAULT_RINGTONE_URL, "Server ringtone");
  }, [applyRingtoneSource]);

  const resetCustomRingtone = useCallback(() => {
    resetRingtoneSource();
    setRingtoneUrl(DEFAULT_RINGTONE_URL);
    setRingtoneLabel("Server ringtone");
    toast.success("Server ringtone restored");
  }, []);

  const resetCustomDialTone = useCallback(() => {
    resetDialToneSource();
    setDialToneUrl("");
    setDialToneLabel("Default dial tone");
    toast.success("Default outgoing tone restored");
  }, []);

  const handleRingtoneUpload = async (file: File) => {
    if (!file.type.startsWith("audio/")) {
      toast.error("Audio file tanlang");
      return;
    }
    setRingtoneUploading(true);
    try {
      const uploaded = await uploadFile(file);
      applyRingtoneSource(uploaded.url, uploaded.fileName || file.name);
    } catch (error) {
      console.error("Ringtone upload failed:", error);
      toast.error("Ringtone upload bo'lmadi");
    } finally {
      setRingtoneUploading(false);
    }
  };

  const handleDialToneUpload = async (file: File) => {
    if (!file.type.startsWith("audio/")) {
      toast.error("Audio file tanlang");
      return;
    }
    setDialToneUploading(true);
    try {
      const uploaded = await uploadFile(file);
      applyDialToneSource(uploaded.url, uploaded.fileName || file.name);
    } catch (error) {
      console.error("Dial tone upload failed:", error);
      toast.error("Outgoing tone upload bo'lmadi");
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
