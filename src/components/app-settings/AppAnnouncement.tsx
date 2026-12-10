"use client";

import { useEffect, useState } from "react";
import { AnnouncementBar } from "@/components/app-settings/AnnouncementBar";
import { announcementDismissKey, type AnnouncementTone } from "@/lib/app-settings";

/**
 * Top-of-app banner. Hidden until mounted so a dismissed text never flashes; dismissal is remembered per text in
 * localStorage, so a new announcement shows again. Storage errors (private mode) just mean it shows.
 */
export function AppAnnouncement({ text, tone }: { text: string; tone: AnnouncementTone }) {
  const key = announcementDismissKey(text);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(key) === "1";
    } catch {
      dismissed = false;
    }
    setVisible(!dismissed);
  }, [key]);

  if (!visible) return null;
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <AnnouncementBar
        text={text}
        tone={tone}
        onDismiss={() => {
          try {
            window.localStorage.setItem(key, "1");
          } catch {
            // not remembered: it shows again next visit
          }
          setVisible(false);
        }}
      />
    </div>
  );
}
