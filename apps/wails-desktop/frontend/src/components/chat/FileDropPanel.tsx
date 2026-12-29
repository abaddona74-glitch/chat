import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { DocumentUpload } from "iconsax-react";

type FileDropPanelProps = {
  className: string;
  /** False where nothing can be written: no chat open, muted, a bot not started. */
  canDrop: boolean;
  onFiles: (files: File[]) => void;
  children: ReactNode;
};

/** The chat pane. Files from the computer can be dropped anywhere on it. */
export function FileDropPanel({ className, canDrop, onFiles, children }: FileDropPanelProps) {
  const [isOver, setIsOver] = useState(false);
  // A picture dragged out of a message also reports "Files", but it is not a new file.
  const isOwnDragRef = useRef(false);

  useEffect(() => {
    const start = () => {
      isOwnDragRef.current = true;
    };
    const end = () => {
      isOwnDragRef.current = false;
    };
    window.addEventListener("dragstart", start, true);
    window.addEventListener("dragend", end, true);
    // When the dragged element was removed meanwhile, there is no "dragend".
    window.addEventListener("pointerdown", end, true);
    return () => {
      window.removeEventListener("dragstart", start, true);
      window.removeEventListener("dragend", end, true);
      window.removeEventListener("pointerdown", end, true);
    };
  }, []);

  // The mouse is silent during a drag. If it moves, the drag ended without telling us.
  useEffect(() => {
    if (!isOver) return;
    const close = () => setIsOver(false);
    window.addEventListener("pointermove", close, true);
    return () => window.removeEventListener("pointermove", close, true);
  }, [isOver]);

  const hasFiles = (event: DragEvent) =>
    !isOwnDragRef.current && event.dataTransfer.types.includes("Files");

  const handleDragOver = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    // Also when refused: otherwise the window opens the file in place of the app.
    event.preventDefault();
    event.dataTransfer.dropEffect = canDrop ? "copy" : "none";
    setIsOver(canDrop);
  };

  const handleDragLeave = (event: DragEvent<HTMLElement>) => {
    // Moving between the elements inside is not leaving.
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsOver(false);
  };

  const handleDrop = (event: DragEvent) => {
    setIsOver(false);
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (canDrop) onFiles(Array.from(event.dataTransfer.files));
  };

  return (
    <main
      className={className}
      onDragEnter={handleDragOver}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {children}
      {isOver && canDrop && (
        <div className="file-drop-overlay">
          <div className="file-drop-frame">
            <DocumentUpload size={56} variant="Linear" color="currentColor" />
            <strong>Fayllarni shu yerga tashlang</strong>
            <span>Yuborishdan oldin ko'rib chiqasiz</span>
          </div>
        </div>
      )}
    </main>
  );
}
