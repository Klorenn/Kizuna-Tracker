import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { photoStamp, workoutDoneCopy } from "@/components/photo-checkin-copy";
import { localDate } from "@/domain/dates";
import type { LogType } from "@/domain/logs";
import { PHOTO_SAVE_ERROR } from "@/lib/photo-copy";
import { useSession } from "../auth/session";
import { useSaved } from "../data/use-saved";
import { forgetPhoto, takeProofPhoto } from "../hoy/photo";
import { clearPendingPhoto, writePendingPhoto } from "../hoy/store";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Button, IconButton, Screen, Txt, useBack } from "../ui";
import { WorkoutDoneSheet } from "../workout/WorkoutDoneSheet";
import { loadPhotoTarget, type PhotoTarget } from "./data";
import { MissingPage } from "./DayLogScreens";
import { useHoldCelebrations } from "./parts";
import { localPhotoTarget, queueProofPhoto } from "./photo-queue";

/** "Foto del día": the proof of a habit, or of one step (`?paso=`). */
export function FotoScreen() {
  const { id, paso } = useLocalSearchParams<{ id: string; paso?: string }>();
  const userId = useSession().session?.user.id ?? "";
  const saved = useSaved(["registro", "foto", id, paso ?? null], (c, u) => loadPhotoTarget(c, u, id, paso));
  // decided once: a photo being taken must not lose its screen because Hoy changed behind it
  const [local] = useState(() => localPhotoTarget(userId, id, paso));
  const target = local ?? saved.data;
  if (target) return <PhotoFlow userId={userId} target={target} />;
  return (
    <Screen title="Foto del día" back saved={saved}>
      <MissingPage />
    </Screen>
  );
}

/** One "Entrenamiento cumplido" per habit and day while the app runs. */
const celebrated = new Set<string>();

/** The phone's camera, the review, then Hoy's outbox sends it; Gym celebrates. */
function PhotoFlow({ userId, target }: { userId: string; target: PhotoTarget }) {
  const { colors } = useTheme();
  const open = useOpen();
  const leave = useBack("/");
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ streakLabel: string | null; note: string } | null>(null);
  const unsent = useRef<string | null>(null);
  const started = useRef(false);
  // Hoy, mounted behind, opens its own sheets when this screen closes
  useHoldCelebrations(true);
  const stamp = useMemo(() => photoStamp(new Date(), target.timeZone), [photo, target.timeZone]);

  async function shoot() {
    if (busy) return;
    setBusy(true);
    setError(null);
    // Android can close the app while the camera is open: Hoy picks the photo up from this note
    writePendingPhoto({ userId, habitId: target.habitId, day: localDate(new Date(), target.timeZone), zone: target.timeZone, ...(target.itemId ? { itemId: target.itemId } : {}) });
    try {
      const shot = await takeProofPhoto();
      if (!shot) return leave();
      if ("error" in shot) return setError(shot.error);
      unsent.current = shot.uri;
      setPhoto(shot.uri);
    } catch {
      setError(PHOTO_SAVE_ERROR);
    } finally {
      clearPendingPhoto();
      setBusy(false);
    }
  }
  const discard = () => {
    if (unsent.current) void forgetPhoto(unsent.current);
    unsent.current = null;
  };
  useEffect(() => {
    if (!started.current) void shoot();
    started.current = true;
    return discard;
    // the camera opens by itself once
  }, []);

  function retake() {
    discard();
    setPhoto(null);
    void shoot();
  }

  function use() {
    if (!unsent.current) return;
    const { created, streak, day } = queueProofPhoto(userId, target, unsent.current);
    unsent.current = null;
    const key = `${target.habitId}:${day}`;
    if (!created || target.preset !== "gym" || celebrated.has(key)) return leave();
    celebrated.add(key);
    setDone(workoutDoneCopy(streak));
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.media }}>
      <View style={{ minHeight: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: 8 }}>
        <IconButton icon={photo ? "caret-left" : "x"} label={photo ? "Volver" : "Cerrar"} color="onMedia" disabled={done !== null} onPress={photo ? retake : leave} />
        <Txt v="bodyMedium" color="onMedia" center numberOfLines={1} accessibilityRole="header" style={{ flex: 1, paddingRight: 44 }}>{photo ? "Revisa la foto" : `${target.name} · foto en vivo`}</Txt>
      </View>
      {photo ? (
        <Image source={{ uri: photo }} accessibilityLabel="Foto tomada ahora" contentFit="cover" style={{ flex: 1 }} />
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}>
          {error ? <Txt color="onMedia" center accessibilityRole="alert">{error}</Txt> : <ActivityIndicator accessibilityLabel="Abriendo la cámara" color={colors.onMedia} />}
        </View>
      )}
      <View style={{ gap: 12, paddingHorizontal: 20, paddingVertical: 16 }}>
        {photo ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <PhosphorIcon name="clock" size={16} color={colors.onMedia} />
              <Txt v="small" color="onMedia">{`${stamp} · sin ubicación`}</Txt>
            </View>
            <Button label="Usar esta foto" icon="check" disabled={done !== null} onPress={use} />
            <Pressable accessibilityRole="button" disabled={done !== null} onPress={retake} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
              <PhosphorIcon name="arrows-clockwise" color={colors.onMedia} />
              <Txt v="bodyMedium" color="onMedia">Tomar otra</Txt>
            </Pressable>
          </>
        ) : (
          <Button label="Abrir la cámara" icon="camera" disabled={busy} onPress={() => void shoot()} />
        )}
      </View>
      <WorkoutDoneSheet open={done !== null} streakLabel={done?.streakLabel ?? null} note={done?.note ?? ""} logType={target.logType as LogType} onClose={leave} onLog={() => open(`/habitos/${target.habitId}/entrenamiento`, "replace")} />
    </View>
  );
}
