import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { rangeText } from "@/components/map/map-view";
import { localDate } from "@/domain/dates";
import { monthStartOf } from "@/domain/outings";
import { tripSpan } from "@/domain/trips";
import type { TripView } from "@/lib/trips-data";
import { actions } from "../api/actions";
import { useSaved } from "../data/use-saved";
import { useViewer } from "../data/viewer";
import { ListCard, Screen, Txt } from "../ui";
import { loadTrips } from "./load";
import { OutingForm } from "./OutingForm";
import { TripLink } from "./trips";

export function ViajeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const viewer = useViewer();
  const trips = useSaved(["mapa", "viajes"], loadTrips);
  const trip = trips.data?.find((t) => t.id === id);
  // a trip made a moment ago is not in the copy yet: wait for the read before saying it does not exist
  const shown = trip || !trips.refreshing ? trips : { ...trips, data: undefined };
  return (
    <Screen title={trip?.name ?? "Viaje"} back="/mapa" saved={[shown, viewer]}>
      {trip && viewer.data ? <Viaje key={trip.id} trip={trip} today={localDate(new Date(), viewer.data.timezone)} /> : <Txt color="muted">No encontramos ese viaje.</Txt>}
    </Screen>
  );
}

function Viaje({ trip, today }: { trip: TripView; today: string }) {
  const current = monthStartOf(today);
  const allowed = [...new Set([current, ...trip.stops.map((s) => s.monthStart)])];
  const span = tripSpan(trip.stops);
  return (
    <>
      {span ? <Txt v="small" color="muted">{rangeText(span.startsOn, span.endsOn)}</Txt> : null}
      <TripLink tripId={trip.id} link={trip.link} canEdit={trip.isOwner} />
      {trip.stops.length > 0 ? (
        <ListCard>
          {trip.stops.map((stop) => (
            <View key={stop.id} style={{ gap: 4, paddingHorizontal: 16, paddingVertical: 12 }}>
              <Txt>{stop.placeName}</Txt>
              <Txt v="small" color="muted">{rangeText(stop.startsOn, stop.endsOn)}</Txt>
              <Txt v="small">{stop.status === "went" ? "Fui" : "Planeado"}</Txt>
            </View>
          ))}
        </ListCard>
      ) : null}
      <OutingForm month={current} today={today} title="Agregar parada" allowedMonths={allowed} save={(plan) => actions.mapa.addTripStop({ ...plan, tripId: trip.id, allowedMonths: allowed })} />
    </>
  );
}
