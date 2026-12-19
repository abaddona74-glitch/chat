import { useState, useEffect, useRef } from "react";
import { CloseCircle, ExportSquare } from "iconsax-react";
import { BrowserOpenURL, OpenMiniBrowser } from "../../platform/bridge";
import { MediaTitleRow, PlayIcon } from "./MediaControls";
import { openMediaViewer } from "./mediaViewerStore";
import {
  OgMeta,
  ogMetaCache,
  fetchOgMeta,
  getSiteName,
  getYouTubeVideoId,
  isYouTubeShortsUrl,
  getInstagramEmbedUrl,
  inlineLinkOpenListeners,
} from "../../utils/linkUtils";

/** Link preview card (Telegram-style) with inline YouTube / Instagram player */
export function LinkPreview({ url }: { url: string }) {
  const [meta, setMeta] = useState<OgMeta | null>(ogMetaCache.get(url) ?? null);
  const [loaded, setLoaded] = useState(ogMetaCache.has(url));
  const [imgError, setImgError] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [igLoaded, setIgLoaded] = useState(false);
  const [igFailed, setIgFailed] = useState(false);

  const ytVideoId = /youtube\.com|youtu\.be/i.test(url) ? getYouTubeVideoId(url) : null;
  const igEmbedUrl = /instagram\.com/i.test(url) ? getInstagramEmbedUrl(url) : null;
  const igVideo = igEmbedUrl ? meta?.video : null;
  const playable = Boolean(ytVideoId || igEmbedUrl);
  const igFrameOpen = playing && Boolean(igEmbedUrl);

  useEffect(() => {
    let active = true;
    fetchOgMeta(url).then((data) => {
      if (!active) return;
      setMeta(data);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [url]);

  useEffect(() => {
    setIgFailed(false);
    if (!igFrameOpen || igLoaded) return;
    const t = window.setTimeout(() => setIgFailed(true), 4500);
    return () => window.clearTimeout(t);
  }, [igFrameOpen, igLoaded]);

  // YouTube and direct videos open in the viewer; other Instagram posts stay inline.
  const play = () => {
    const common = { title: meta?.title, poster: meta?.image ?? undefined, pageUrl: url };
    if (ytVideoId) {
      const shorts = isYouTubeShortsUrl(url);
      openMediaViewer({
        ...common,
        kind: "youtube",
        videoId: ytVideoId,
        shorts,
        ratio: shorts ? 9 / 16 : 16 / 9,
        caption: "YouTube",
      });
    } else if (igVideo) {
      openMediaViewer({ ...common, kind: "video", src: igVideo, ratio: 9 / 16, caption: "Instagram" });
    } else {
      setPlaying(true);
    }
  };
  const playRef = useRef(play);
  playRef.current = play;

  useEffect(() => {
    const openInline = (targetUrl: string) => {
      if (targetUrl === url && playable) playRef.current();
    };
    inlineLinkOpenListeners.add(openInline);
    return () => {
      inlineLinkOpenListeners.delete(openInline);
    };
  }, [url, playable]);

  if (!loaded || !meta || (!meta.title && !meta.description && !meta.image)) {
    return null; // No OG meta or still loading: keep chat clean without empty spinning boxes
  }

  const close = () => {
    setPlaying(false);
    setIgLoaded(false);
  };

  if (igFrameOpen) {
    const actions = (
      <>
        <button
          type="button"
          className="mp-btn"
          onClick={() => {
            close();
            OpenMiniBrowser(url);
          }}
          title="Brauzerda ochish"
        >
          <ExportSquare size={16} variant="Linear" color="currentColor" />
        </button>
        <button type="button" className="mp-btn" onClick={close} title="Pleyerni yopish">
          <CloseCircle size={17} variant="Linear" color="currentColor" />
        </button>
      </>
    );
    return (
      <div className="link-preview media playing" onClick={(e) => e.stopPropagation()}>
        <div className="instagram-player-wrap">
          <iframe
            src={igEmbedUrl ?? undefined}
            allow="autoplay; clipboard-write; encrypted-media; picture-in-picture"
            title={meta.title || "Instagram posti"}
            onLoad={() => setIgLoaded(true)}
          />
        </div>
        {igFailed && (
          <div className="instagram-inline-warning">
            Instagram shu yerda ochilmadi. Avval hisobga kirish kerak bo'lishi mumkin.
            <button
              type="button"
              className="mp-text-btn"
              onClick={() => BrowserOpenURL("https://www.instagram.com/accounts/login/")}
            >
              Kirish
            </button>
          </div>
        )}
        <div className="mp-bar">
          <MediaTitleRow title={meta.title}>{actions}</MediaTitleRow>
        </div>
      </div>
    );
  }

  const siteName = meta.siteName || getSiteName(url);
  const hasImage = Boolean(meta.image) && !imgError;

  return (
    <div
      className={`link-preview${hasImage || playable ? " media" : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        if (playable) play();
        else OpenMiniBrowser(url);
      }}
    >
      {hasImage && (
        <div className={`link-preview-image${ytVideoId ? " youtube" : ""}`}>
          <img src={meta.image ?? undefined} alt="" onError={() => setImgError(true)} />
          {playable && (
            <div className="mp-play-circle">
              <PlayIcon playing={false} size={24} />
            </div>
          )}
        </div>
      )}
      <div className="link-preview-body">
        {siteName && <div className="link-preview-site">{siteName}</div>}
        {meta.title && <div className="link-preview-title">{meta.title}</div>}
        {meta.description && (
          <div className="link-preview-desc">
            {meta.description.length > 150
              ? meta.description.slice(0, 150) + "…"
              : meta.description}
          </div>
        )}
      </div>
    </div>
  );
}
