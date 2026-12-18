import { Dispatch, SetStateAction, useState } from "react";
import toast from "react-hot-toast";
import { MAX_LOCATION_ACCURACY_M } from "../lib/location";
import { GetGeoLocation } from "../platform/bridge";
import { MessageType } from "../types";

type LocationPickerOptions = {
  setMessageType: Dispatch<SetStateAction<MessageType>>;
};

/** The location attached to the next message. */
export function useLocationPicker({
  setMessageType,
}: LocationPickerOptions) {
  const [locationLat, setLocationLat] = useState("");
  const [locationLng, setLocationLng] = useState("");
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);

  const handleGetLocation = () => {
    setMessageType("LOCATION");
    setLocationAccuracy(null);
    toast("Detecting location...");

    const applyDetectedLocation = (
      lat: number,
      lng: number,
      accuracy?: number,
    ) => {
      if (
        typeof accuracy === "number" &&
        Number.isFinite(accuracy) &&
        accuracy > MAX_LOCATION_ACCURACY_M
      ) {
        toast.error(
          `Location accuracy is too low (~${Math.round(accuracy)}m). Move to open area and try again.`,
        );
        return false;
      }

      setLocationLat(String(lat));
      setLocationLng(String(lng));
      setLocationAccuracy(
        typeof accuracy === "number" && Number.isFinite(accuracy)
          ? accuracy
          : null,
      );
      const accuracyText =
        typeof accuracy === "number" && Number.isFinite(accuracy)
          ? ` (accuracy: ~${Math.round(accuracy)}m)`
          : "";
      toast.success(`Location detected!${accuracyText}`);
      return true;
    };

    // 1) Try native Windows Location API via Go backend (Wi-Fi triangulation, GPS — same as Chrome)
    const tryNativeGeo = async () => {
      try {
        const res = await GetGeoLocation();
        if (res && res.latitude && res.longitude && !res.error) {
          if (
            applyDetectedLocation(
              Number(res.latitude),
              Number(res.longitude),
              Number(res.accuracy),
            )
          ) {
            return;
          }
        }
      } catch { }
      // Fallback to browser geolocation API
      tryBrowserGeo();
    };

    // 2) Try navigator.geolocation (WebView2)
    const tryBrowserGeo = () => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            if (
              !applyDetectedLocation(
                position.coords.latitude,
                position.coords.longitude,
                position.coords.accuracy,
              )
            ) {
              toast.error(
                "Could not detect precise location. Check GPS/location settings and try again.",
              );
            }
          },
          () => {
            toast.error(
              "Location not detected. Enable device location and try again.",
            );
            setMessageType("TEXT");
          },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
        );
      } else {
        toast.error("Geolocation is not available on this device.");
        setMessageType("TEXT");
      }
    };

    tryNativeGeo();
  };

  return {
    handleGetLocation,
    locationLat,
    setLocationLat,
    locationLng,
    setLocationLng,
    locationAccuracy,
    setLocationAccuracy,
  };
}
