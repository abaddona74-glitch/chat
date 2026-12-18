import { useCallback } from "react";

type LoopbackCallTestOptions = {
  getCallMicStream: () => Promise<MediaStream>;
  applyRNNoiseFilter: (rawStream: MediaStream) => Promise<MediaStream>;
};

/** Checks the call audio path by calling this device itself. */
export function useLoopbackCallTest({
  getCallMicStream,
  applyRNNoiseFilter,
}: LoopbackCallTestOptions) {
  const runLoopbackCallTest = useCallback(async (): Promise<boolean> => {
    console.info(
      "[Loopback] ▶ start E2E test (mic → RNNoise → RTCPeerConnection loopback → audio element)",
    );
    let micStream: MediaStream | null = null;
    let processed: MediaStream | null = null;
    let pc1: RTCPeerConnection | null = null;
    let pc2: RTCPeerConnection | null = null;
    let testAudio: HTMLAudioElement | null = null;
    let monitorTimer: number | null = null;
    const cleanup = () => {
      if (monitorTimer) window.clearInterval(monitorTimer);
      try {
        pc1?.close();
      } catch { }
      try {
        pc2?.close();
      } catch { }
      try {
        processed?.getTracks().forEach((t) => t.stop());
      } catch { }
      try {
        micStream?.getTracks().forEach((t) => t.stop());
      } catch { }
      if (testAudio) {
        try {
          testAudio.pause();
        } catch { }
        testAudio.srcObject = null;
        testAudio.remove();
      }
    };

    try {
      micStream = await getCallMicStream();
      const rawT = micStream.getAudioTracks()[0];
      console.info(
        `[Loopback] mic raw track: id=${rawT?.id} state=${rawT?.readyState} muted=${rawT?.muted} enabled=${rawT?.enabled} label="${rawT?.label}"`,
      );
      if (!rawT || rawT.readyState !== "live") {
        console.error("[Loopback] FAIL: raw mic track not live");
        cleanup();
        return false;
      }

      processed = await applyRNNoiseFilter(micStream);
      const procT = processed.getAudioTracks()[0];
      console.info(
        `[Loopback] processed (post-RNNoise): id=${procT?.id} state=${procT?.readyState} muted=${procT?.muted} enabled=${procT?.enabled}`,
      );
      if (!procT || procT.readyState !== "live") {
        console.error(
          "[Loopback] FAIL: processed track not live after RNNoise",
        );
        cleanup();
        return false;
      }

      pc1 = new RTCPeerConnection();
      pc2 = new RTCPeerConnection();
      pc1.onicecandidate = (e) => {
        if (e.candidate) pc2!.addIceCandidate(e.candidate).catch(() => { });
      };
      pc2.onicecandidate = (e) => {
        if (e.candidate) pc1!.addIceCandidate(e.candidate).catch(() => { });
      };
      pc1.oniceconnectionstatechange = () =>
        console.info(`[Loopback] pc1 ICE: ${pc1!.iceConnectionState}`);
      pc2.oniceconnectionstatechange = () =>
        console.info(`[Loopback] pc2 ICE: ${pc2!.iceConnectionState}`);

      testAudio = document.createElement("audio");
      testAudio.autoplay = true;
      (testAudio as any).playsInline = true;
      testAudio.volume = 1;
      document.body.appendChild(testAudio);

      pc2.ontrack = (e) => {
        console.info(
          `[Loopback] pc2 ontrack: kind=${e.track.kind} id=${e.track.id} streams=${e.streams.length}`,
        );
        const s = e.streams[0] || new MediaStream([e.track]);
        testAudio!.srcObject = s;
        testAudio!
          .play()
          .then(() => console.info("[Loopback] testAudio.play() OK"))
          .catch((err) =>
            console.warn("[Loopback] testAudio.play() failed:", err),
          );
      };

      processed.getTracks().forEach((t) => {
        const sender = pc1!.addTrack(t, processed!);
        console.info(
          `[Loopback] pc1 addTrack kind=${t.kind} id=${t.id} senderTrack=${sender.track?.id}`,
        );
      });

      const offer = await pc1.createOffer();
      await pc1.setLocalDescription(offer);
      await pc2.setRemoteDescription(offer);
      const answer = await pc2.createAnswer();
      await pc2.setLocalDescription(answer);
      await pc1.setRemoteDescription(answer);
      const audioMline = (offer.sdp || "")
        .split("\n")
        .find((l) => l.startsWith("m=audio"));
      console.info(`[Loopback] SDP audio m-line: ${audioMline?.trim()}`);

      // Monitor inbound audio bytes for 5 sec to confirm media flow
      let lastBytes = 0;
      let samples = 0;
      let bytesEverGrew = false;
      monitorTimer = window.setInterval(async () => {
        if (!pc2) return;
        const stats = await pc2.getStats();
        let inboundBytes = 0;
        let packetsReceived = 0;
        stats.forEach((r: any) => {
          if (r.type === "inbound-rtp" && r.kind === "audio") {
            inboundBytes = r.bytesReceived || 0;
            packetsReceived = r.packetsReceived || 0;
          }
        });
        const delta = inboundBytes - lastBytes;
        if (delta > 0) bytesEverGrew = true;
        console.info(
          `[Loopback] @${++samples}s inbound bytes=${inboundBytes} (Δ${delta}) pkts=${packetsReceived}`,
        );
        lastBytes = inboundBytes;
      }, 1000);

      await new Promise((r) => setTimeout(r, 5500));
      window.clearInterval(monitorTimer);
      monitorTimer = null;
      cleanup();

      if (bytesEverGrew) {
        console.info(
          "[Loopback] ✅ PASS: media bytes flowed end-to-end. Audio pipeline OK.",
        );
        return true;
      }
      console.error(
        "[Loopback] ❌ FAIL: zero inbound audio bytes received in 5s. Pipeline broken.",
      );
      return false;
    } catch (err) {
      console.error("[Loopback] exception:", err);
      cleanup();
      return false;
    }
  }, [getCallMicStream]);

  return {
    runLoopbackCallTest,
  };
}
