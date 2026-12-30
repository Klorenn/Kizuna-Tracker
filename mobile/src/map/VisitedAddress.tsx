import { useEffect, useState } from "react";
import { View } from "react-native";
import { Sheet, Txt } from "../ui";
import { addressAt } from "./api";

export type VisitedPlace = { title: string; address: string | null; lat: number; lng: number };

/** The stored address, or the one looked up from the place's coordinates (never the phone's). */
export function AddressLine({ address, lat, lng }: Pick<VisitedPlace, "address" | "lat" | "lng">) {
  // null: being looked up; "": it could not be read
  const [found, setFound] = useState<string | null>(null);
  useEffect(() => {
    if (address) return;
    let gone = false;
    setFound(null);
    addressAt(lat, lng).then((a) => { if (!gone) setFound(a ?? ""); }, () => { if (!gone) setFound(""); });
    return () => { gone = true; };
  }, [address, lat, lng]);
  const line = address || found;
  return (
    <View>
      <Txt v="small" color="muted">Dirección</Txt>
      <Txt>{line || (line === "" ? "No pudimos leer la dirección." : "Buscando la dirección…")}</Txt>
    </View>
  );
}

export function VisitedAddress({ place, onClose }: { place: VisitedPlace | null; onClose: () => void }) {
  return (
    <Sheet open={place !== null} title={place?.title ?? "Lugar"} onClose={onClose}>
      {place ? <AddressLine {...place} /> : null}
    </Sheet>
  );
}
