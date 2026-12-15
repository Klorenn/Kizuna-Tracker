"use client";

import { Camera, Images } from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "./ui/Button";
import { Sheet } from "./ui/Sheet";

// neither is on screen until the person asks for a photo
const CameraCapture = dynamic(() => import("./CameraCapture").then((m) => m.CameraCapture), { ssr: false });
const PhotoCropper = dynamic(() => import("./PhotoCropper").then((m) => m.PhotoCropper), { ssr: false });

/** Labels of the shared profile / background photo flow (app sheet → crop → save). */
export const PHOTO_PICKER_CAMERA = "Tomar foto";
export const PHOTO_PICKER_GALLERY = "Elegir de la galería";
export const PHOTO_PICKER_CROP_TITLE = "Encuadra tu foto";
export const PHOTO_PICKER_SAVE = "Guardar";

/**
 * The app's own "add a photo" flow: a sheet with Tomar foto (the in-app camera, which asks for the
 * camera permission itself) and Elegir de la galería, then the finger framing (PhotoCropper). The
 * system picker is never the first step — only after choosing Galería. Cancel from camera or crop
 * returns to this sheet. Render `ui` once and call `open()` from a button; `onPhoto` gets the framed JPEG.
 */
export function usePhotoPicker({
  title,
  aspect,
  round = false,
  outWidth,
  onPhoto,
}: {
  title: string;
  /** Frame width / height; a function is read when the framing opens (the screen's own shape). */
  aspect: number | (() => number);
  round?: boolean;
  outWidth: number;
  onPhoto: (jpeg: Blob) => void;
}): { ui: ReactNode; open: () => void } {
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<"closed" | "source" | "camera">("closed");
  const [picked, setPicked] = useState<{ photo: Blob; aspect: number } | null>(null);

  const frame = (photo: Blob) => {
    setStep("closed");
    setPicked({ photo, aspect: typeof aspect === "function" ? aspect() : aspect });
  };

  const backToSource = () => {
    setPicked(null);
    setStep("source");
  };

  const ui = (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) frame(file);
          // cancelled system picker: keep the app sheet open
        }}
      />
      <Sheet open={step === "source"} title={title} onClose={() => setStep("closed")}>
        <Button onClick={() => setStep("camera")}>
          <Camera size={20} weight="light" aria-hidden />
          {PHOTO_PICKER_CAMERA}
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            // keep the app sheet open until a file is chosen (or the person cancels the system picker)
            fileRef.current?.click();
          }}
        >
          <Images size={20} weight="light" aria-hidden />
          {PHOTO_PICKER_GALLERY}
        </Button>
      </Sheet>
      {step === "camera" ? (
        <CameraCapture title={title} onCapture={frame} onClose={backToSource} />
      ) : null}
      {picked ? (
        <PhotoCropper
          photo={picked.photo}
          aspect={picked.aspect}
          round={round}
          outWidth={outWidth}
          title={PHOTO_PICKER_CROP_TITLE}
          confirmLabel={PHOTO_PICKER_SAVE}
          onCancel={backToSource}
          onDone={(jpeg) => {
            setPicked(null);
            onPhoto(jpeg);
          }}
        />
      ) : null}
    </>
  );
  return { ui, open: () => setStep("source") };
}
