"use client";

import { MapPin } from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { saveGymPlace } from "@/app/(app)/registros/workout-actions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Segmented } from "@/components/ui/Segmented";
import { GYM_RADIUS_M, atGym, distanceMeters, type LatLng, type Venue } from "@/domain/gym-place";
import type { PlacePick } from "@/domain/outings";

const OutingMap = dynamic(() => import("@/components/map/OutingMap").then((m) => m.OutingMap), { ssr: false });

export type SavedGym = { name: string; lat: number; lng: number };

function metersAway(here: LatLng, gym: LatLng): string {
  const meters = Math.round(distanceMeters(here, gym));
  return meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(1)} km`;
}

/**
 * Casa skips the map. Gym asks for a saved place and the phone's location at this moment.
 * A point farther than GYM_RADIUS_M does not count.
 */
export function GymVenue({
  gym,
  venue,
  here,
  verified,
  onVenue,
  onGym,
  onLocated,
}: {
  gym: SavedGym | null;
  venue: Venue;
  here: LatLng | null;
  verified: boolean;
  onVenue: (venue: Venue) => void;
  onGym: (gym: SavedGym) => void;
  onLocated: (here: LatLng) => void;
}) {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<PlacePick[]>([]);
  const [searching, setSearching] = useState(false);
  const [savingPlace, setSavingPlace] = useState(false);
  const [locating, setLocating] = useState(false);
  const [changing, setChanging] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function search() {
    const q = query.trim();
    setNote(null);
    if (q.length < 3) {
      setPlaces([]);
      setNote("Escribe al menos 3 letras del gym.");
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(`/api/places/search?q=${encodeURIComponent(q)}`);
      const body: unknown = await res.json();
      const list =
        body && typeof body === "object" && Array.isArray((body as { places?: unknown }).places)
          ? (body as { places: PlacePick[] }).places
          : [];
      setPlaces(list);
      if (!res.ok || list.length === 0) setNote("No encontramos ese lugar. Prueba con el nombre y la comuna.");
    } catch {
      setPlaces([]);
      setNote("No pudimos buscar lugares. Inténtalo de nuevo.");
    } finally {
      setSearching(false);
    }
  }

  async function pick(place: PlacePick) {
    setSavingPlace(true);
    setNote(null);
    const saved = await saveGymPlace({ name: place.name, lat: place.lat, lng: place.lng });
    setSavingPlace(false);
    if (!saved.ok) {
      setNote(saved.error);
      return;
    }
    onGym({ name: place.name, lat: place.lat, lng: place.lng });
    setPlaces([]);
    setChanging(false);
    setQuery("");
  }

  function locate() {
    setNote(null);
    if (!navigator.geolocation) {
      setNote("Este navegador no entrega la ubicación.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        onLocated({ lat: position.coords.latitude, lng: position.coords.longitude });
      },
      () => {
        setLocating(false);
        setNote("Activa la ubicación para confirmar que estás en el gym.");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }

  const near = gym && here ? atGym(here, gym) : false;
  const pins = [
    ...(gym ? [{ id: "gym", lat: gym.lat, lng: gym.lng, title: gym.name, visited: true }] : []),
    ...(here ? [{ id: "you", lat: here.lat, lng: here.lng, title: "Tú", visited: near }] : []),
  ];

  return (
    <section className="flex flex-col gap-3">
      <SectionHeader label="Dónde entrenaste" />
      <Segmented
        label="Dónde entrenaste"
        value={venue}
        onChange={onVenue}
        options={[
          { value: "home", label: "Casa" },
          { value: "gym", label: "Gym" },
        ]}
      />
      {venue === "home" ? (
        <p className="text-small text-muted">En casa no hace falta el mapa.</p>
      ) : (
        <>
          {gym && !changing ? (
            <div className="flex items-center gap-3">
              <MapPin size={20} weight="light" className="shrink-0 text-ink" aria-hidden />
              <p className="min-w-0 flex-1 truncate text-body text-ink">{gym.name}</p>
              <button type="button" className="text-small font-medium text-accent" onClick={() => setChanging(true)}>
                Cambiar
              </button>
            </div>
          ) : (
            <form
              className="flex flex-col gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void search();
              }}
            >
              <Input label="Busca tu gym" name="gym" value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" />
              <Button type="submit" variant="secondary" disabled={searching || savingPlace}>
                Buscar
              </Button>
            </form>
          )}
          {places.length > 0 ? (
            <ul className="flex flex-col overflow-hidden rounded-md border border-line">
              {places.map((place) => (
                <li key={place.placeKey} className="border-t border-line first:border-t-0">
                  <button
                    type="button"
                    disabled={savingPlace}
                    onClick={() => void pick(place)}
                    className="flex min-h-11 w-full flex-col items-start px-4 py-2 text-left hover:bg-field"
                  >
                    <span className="text-body text-ink">{place.name}</span>
                    {place.detail ? <span className="text-small text-muted">{place.detail}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {gym ? (
            <>
              <div className="h-56 overflow-hidden rounded-md border border-line">
                <OutingMap pins={pins} zones={[]} />
              </div>
              <Button type="button" variant="secondary" onClick={locate} disabled={locating}>
                {locating ? "Buscando tu ubicación…" : "Ver si estoy en el gym"}
              </Button>
              {verified && !here ? (
                <p className="text-small text-muted">Este día ya quedó verificado en {gym.name}.</p>
              ) : null}
              {here ? (
                <p className="text-small text-ink">
                  {near
                    ? "Estás en el gym."
                    : `Estás a ${metersAway(here, gym)}. Para marcarlo tienes que estar a menos de ${GYM_RADIUS_M} m.`}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-small text-muted">Guarda tu gym y después confirmamos que estás ahí.</p>
          )}
        </>
      )}
      {note ? (
        <p role="alert" className="text-small text-ink">
          {note}
        </p>
      ) : null}
    </section>
  );
}
