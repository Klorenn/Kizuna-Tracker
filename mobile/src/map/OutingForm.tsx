import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { dayText } from "@/components/map/map-view";
import { checkPlan, formMonths } from "@/components/map/outing-form";
import { cleanVisitDay, type PlacePick } from "@/domain/outings";
import type { LocalDate } from "@/domain/types";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Chip, ChipRow, FieldNote, Input, ListCard, PickerField, Sheet, TextButton, Txt } from "../ui";
import { searchPlaces } from "./api";
import type { Friend } from "./load";

type Plan = { place: PlacePick; startsOn: string; endsOn: string; note: string; month: LocalDate };
type Props = {
  month: LocalDate;
  today: LocalDate;
  title?: string;
  allowedMonths?: LocalDate[];
  /** a trip saves its stops its own way */
  save?: (input: Plan) => Promise<{ ok: true } | { ok: false; error: string }>;
  company?: { friends: Friend[] };
  /** a place already visited: one optional past day instead of a plan */
  memory?: boolean;
  quiet?: boolean;
  editing?: { id: string; place: PlacePick | null; startsOn: string; endsOn: string; note: string; rememberedOn?: string };
};

const longDay = (d: string) => `${dayText(d)} de ${d.slice(0, 4)}`;

/** A button and its sheet: plan an outing, remember a visit, add a stop to a trip, or edit one of them. */
export function OutingForm({ month, today, title = "Agregar salida", allowedMonths, save, company, memory = false, quiet = false, editing }: Props) {
  const { months, boundStart, boundEnd, initialDay } = formMonths(month, today, allowedMonths);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(editing?.place?.name ?? "");
  const [place, setPlace] = useState<PlacePick | null>(editing?.place ?? null);
  const [startsOn, setStartsOn] = useState(editing?.startsOn || initialDay);
  const [endsOn, setEndsOn] = useState(editing?.endsOn || initialDay);
  const [note, setNote] = useState(editing?.note ?? "");
  const [friendId, setFriendId] = useState("");
  const [guestName, setGuestName] = useState("");
  const [rememberedOn, setRememberedOn] = useState(editing?.rememberedOn ?? "");
  const { run, pending, error, setError } = useAction();

  const done = () => {
    setOpen(false);
    if (editing) return;
    setQuery("");
    setPlace(null);
    setNote("");
    setRememberedOn("");
  };
  function submit() {
    if (!place) return setError("No encontramos ese lugar.");
    if (memory) {
      const day = cleanVisitDay(rememberedOn, today);
      if (!day.ok) return setError(day.error);
      const visit = { place, on: rememberedOn, today };
      return void run(async () => (editing ? await actions.mapa.updateVisit({ id: editing.id, ...visit }) : await actions.mapa.logVisit(visit)), { success: done });
    }
    const check = checkPlan({ place, startsOn, endsOn, note, months, trip: Boolean(save), friendId, guestName });
    if (!check.ok) return setError(check.error);
    const plan = { place, startsOn, endsOn, note, month: check.month };
    void run(
      async () => {
        if (editing) return await actions.mapa.updateOuting({ id: editing.id, ...plan });
        return save ? await save(plan) : await actions.mapa.createOuting({ ...plan, guestName, friendId: friendId || null });
      },
      { success: done },
    );
  }

  return (
    <>
      {quiet ? <TextButton label={title} color="ink" onPress={() => setOpen(true)} /> : <Button small label={title} onPress={() => setOpen(true)} />}
      <Sheet
        open={open}
        title={title}
        onClose={() => setOpen(false)}
        footer={
          <>
            <FieldNote error={error} />
            <Button label="Guardar" pending={pending} onPress={submit} />
          </>
        }
      >
        <PlaceSearch query={query} onQuery={setQuery} place={place} onPlace={setPlace} />
        {memory ? (
          <PickerField
            mode="date"
            label="Si te acuerdas, ¿cuándo?"
            value={rememberedOn || null}
            onChange={setRememberedOn}
            format={longDay}
            min={`${Number(today.slice(0, 4)) - 30}-01-01`}
            max={today}
            helper={rememberedOn ? <TextButton label="Quitar fecha" onPress={() => setRememberedOn("")} /> : null}
          />
        ) : (
          <>
            {company ? (
              <>
                <View style={{ gap: 8 }}>
                  <Txt v="small">Con un amigo</Txt>
                  <ChipRow scroll>
                    <Chip label="Sin amigo de la app" selected={friendId === ""} onPress={() => setFriendId("")} />
                    {company.friends.map((f) => <Chip key={f.id} label={f.name} selected={friendId === f.id} onPress={() => setFriendId(f.id)} />)}
                  </ChipRow>
                </View>
                <Input label="O un nombre, si no tiene la app" value={guestName} maxLength={40} placeholder="Mamá" onChangeText={setGuestName} />
              </>
            ) : null}
            <PickerField mode="date" label="Desde" value={startsOn} onChange={setStartsOn} format={longDay} min={boundStart} max={boundEnd} />
            <PickerField mode="date" label="Hasta" value={endsOn} onChange={setEndsOn} format={longDay} min={boundStart} max={boundEnd} />
            <Input label="Nota" value={note} maxLength={280} multiline onChangeText={setNote} />
          </>
        )}
      </Sheet>
    </>
  );
}

type Search = { state: "idle" | "searching" | "failed" } | { state: "done"; places: PlacePick[] };

/** Looks places up while the person types (three letters, 400 ms). The picked one stays until another is picked. */
function PlaceSearch({ query, onQuery, place, onPlace }: { query: string; onQuery: (q: string) => void; place: PlacePick | null; onPlace: (p: PlacePick) => void }) {
  const { colors } = useTheme();
  const [search, setSearch] = useState<Search>({ state: "idle" });
  const q = query.trim();
  const settled = q.length < 3 || q === place?.name;
  useEffect(() => {
    if (settled) return setSearch({ state: "idle" });
    let gone = false;
    setSearch((s) => (s.state === "done" && s.places.length > 0 ? s : { state: "searching" }));
    const timer = setTimeout(() => {
      searchPlaces(q).then(
        (places) => { if (!gone) setSearch({ state: "done", places }); },
        () => { if (!gone) setSearch({ state: "failed" }); },
      );
    }, 400);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [q, settled]);
  const places = search.state === "done" ? search.places : [];
  return (
    <>
      <Input label="Busca un lugar" value={query} onChangeText={onQuery} autoComplete="off" autoCorrect={false} />
      {place ? <Txt v="small">{place.name}</Txt> : null}
      {search.state === "failed" ? <FieldNote error="No pudimos buscar lugares. Inténtalo de nuevo." /> : null}
      {search.state === "searching" ? <Txt v="small" color="muted">Buscando opciones…</Txt> : null}
      {search.state === "done" && places.length === 0 ? <Txt v="small">No encontramos ese lugar en Chile. Prueba con el nombre y la comuna.</Txt> : null}
      {places.length > 0 ? (
        <ListCard>
          {places.map((hit) => (
            <Pressable
              key={hit.placeKey}
              accessibilityRole="button"
              onPress={() => {
                onPlace(hit);
                onQuery(hit.name);
              }}
              style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", paddingHorizontal: 12, paddingVertical: 8, backgroundColor: pressed ? colors.field : "transparent" })}
            >
              <Txt>{hit.name}</Txt>
              {hit.detail ? <Txt v="small" color="muted">{hit.detail}</Txt> : null}
            </Pressable>
          ))}
        </ListCard>
      ) : null}
    </>
  );
}
