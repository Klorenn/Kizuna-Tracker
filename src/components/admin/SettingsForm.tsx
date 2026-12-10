"use client";

import { Megaphone, ShieldWarning, UserPlus, AndroidLogo } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";
import { AnnouncementBar } from "@/components/app-settings/AnnouncementBar";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { SETTINGS_TEXT_MAX, type AnnouncementTone, type PublicSettings } from "@/lib/app-settings";

const field =
  "w-full rounded-md border border-outline-strong bg-paper px-3 text-body text-ink transition-[border-color,box-shadow] duration-[120ms] placeholder:text-muted focus:border-accent focus:shadow-[inset_0_0_0_1px_var(--color-accent)] focus:outline-none";
const saveBtn =
  "inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-accent px-5 text-body font-semibold text-on-accent transition-colors duration-[120ms] hover:bg-accent-hover sm:w-auto";

function Card({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-surface p-4 shadow-card sm:p-5">
      <div className="mb-4 flex items-start gap-3">
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
          {icon}
        </span>
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
          <p className="mt-0.5 text-small text-pretty text-muted">{description}</p>
        </div>
      </div>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

/** Checkbox drawn as a switch: the native input stays (keyboard, form value "on"), the track only mirrors it. */
function Switch({ name, label, hint, checked, onChange }: { name: string; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-md bg-field px-3.5 py-3">
      <span className="min-w-0">
        <span className="block text-body font-medium text-ink">{label}</span>
        {hint ? <span className="mt-0.5 block text-small text-muted">{hint}</span> : null}
      </span>
      <input type="checkbox" role="switch" name={name} checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className="relative h-7 w-12 shrink-0 rounded-full bg-outline-strong transition-colors duration-[120ms] peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:left-0.5 after:top-0.5 after:size-6 after:rounded-full after:bg-surface after:shadow-card after:transition-transform after:duration-[160ms] peer-checked:after:translate-x-5 motion-reduce:after:transition-none"
      />
    </label>
  );
}

function Counter({ value }: { value: string }) {
  return (
    <span className={`text-label tabular-nums ${value.length > SETTINGS_TEXT_MAX ? "text-alert-text" : "text-muted"}`}>
      {value.length}/{SETTINGS_TEXT_MAX}
    </span>
  );
}

/** The four editable settings in one form; one save writes them all (and is audited once). */
export function SettingsForm({ initial, action }: { initial: PublicSettings; action: (fd: FormData) => Promise<never> }) {
  const [text, setText] = useState(initial.announcementText ?? "");
  const [tone, setTone] = useState<AnnouncementTone>(initial.announcementTone);
  const [active, setActive] = useState(initial.announcementActive);
  const [maintenance, setMaintenance] = useState(initial.maintenance);
  const [message, setMessage] = useState(initial.maintenanceMessage ?? "");
  const [signups, setSignups] = useState(initial.signupsOpen);
  const turningMaintenanceOn = maintenance && !initial.maintenance;

  return (
    <form action={action} className="flex flex-col gap-5">
      <Card icon={<Megaphone size={20} weight="fill" />} title="Aviso para todos" description="Una franja arriba de la app. Cada persona puede cerrarla; si cambias el texto, vuelve a aparecer.">
        <Switch name="announcementActive" label="Mostrar aviso" checked={active} onChange={setActive} />
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="announcementText" className="text-small text-ink">
              Texto del aviso
            </label>
            <Counter value={text} />
          </div>
          <textarea
            id="announcementText"
            name="announcementText"
            rows={2}
            maxLength={SETTINGS_TEXT_MAX}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ej.: Esta noche actualizamos Kizuna, puede ir lento un rato."
            className={`${field} min-h-20 resize-y py-2.5`}
          />
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-small text-ink">Tono</legend>
          <div className="flex gap-2">
            {(
              [
                ["info", "Informativo"],
                ["warning", "Importante"],
              ] as const
            ).map(([v, l]) => (
              <label
                key={v}
                className={`inline-flex h-10 cursor-pointer items-center rounded-full px-4 text-small font-medium transition-colors duration-[120ms] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                  tone === v ? "border-[1.5px] border-accent bg-accent-soft text-accent" : "bg-field text-ink hover:bg-line"
                }`}
              >
                <input type="radio" name="announcementTone" value={v} checked={tone === v} onChange={() => setTone(v)} className="sr-only" />
                {l}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-col gap-2">
          <p className="text-small text-muted">Vista previa{active ? "" : " (el aviso está apagado)"}</p>
          <div className={`rounded-md border border-dashed border-line bg-paper p-3 ${active ? "" : "opacity-60"}`}>
            <AnnouncementBar text={text.trim() || "Escribe un texto para verlo aquí."} tone={tone} onDismiss={() => undefined} />
          </div>
        </div>
      </Card>

      <Card icon={<ShieldWarning size={20} weight="fill" />} title="Modo mantenimiento" description="Quien no sea admin verá una pantalla de mantenimiento en la app. El panel, el inicio de sesión, /beta y las páginas legales siguen funcionando.">
        <Switch
          name="maintenance"
          label="Activar mantenimiento"
          hint={initial.maintenance ? "Está activo ahora mismo." : undefined}
          checked={maintenance}
          onChange={setMaintenance}
        />
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="maintenanceMessage" className="text-small text-ink">
              Mensaje (opcional)
            </label>
            <Counter value={message} />
          </div>
          <textarea
            id="maintenanceMessage"
            name="maintenanceMessage"
            rows={2}
            maxLength={SETTINGS_TEXT_MAX}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Kizuna vuelve en un rato. Tus hábitos y rachas están a salvo."
            className={`${field} min-h-20 resize-y py-2.5`}
          />
        </div>
      </Card>

      <Card icon={<UserPlus size={20} weight="fill" />} title="Registros nuevos" description="Si los cierras, nadie puede crear cuenta nueva. Quien ya tiene cuenta entra con normalidad.">
        <Switch
          name="signupsOpen"
          label="Permitir registros"
          hint={signups ? "Abiertos." : "Cerrados: se mostrará «Los registros están cerrados por ahora.»"}
          checked={signups}
          onChange={setSignups}
        />
      </Card>

      <Card icon={<AndroidLogo size={20} weight="fill" />} title="Versión mínima de Android" description="La app de Android con una versión menor pedirá actualizar desde Google Play. Déjalo vacío para no exigir ninguna.">
        <div className="flex max-w-xs flex-col gap-2">
          <label htmlFor="minAndroidVersion" className="text-small text-ink">
            Versión mínima
          </label>
          <input
            id="minAndroidVersion"
            name="minAndroidVersion"
            defaultValue={initial.minAndroidVersion ?? ""}
            inputMode="decimal"
            pattern="\d{1,4}\.\d{1,4}\.\d{1,4}"
            title="Formato 1.2.3"
            placeholder="1.1.4"
            autoComplete="off"
            className={`${field} h-11 font-mono`}
          />
          <span className="text-small text-muted">Formato 1.2.3.</span>
        </div>
      </Card>

      <div className="sticky bottom-0 z-10 -mx-5 flex flex-col gap-2 border-t border-line bg-paper/95 px-5 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-end lg:mx-0 lg:rounded-lg lg:border">
        {turningMaintenanceOn ? (
          <ConfirmSubmit
            trigger="Guardar y activar mantenimiento"
            question="¿Activar el modo mantenimiento?"
            detail="Quien no sea admin dejará de poder usar la app hasta que lo desactives."
            confirmLabel="Sí, activar y guardar"
          />
        ) : (
          <button type="submit" className={saveBtn}>
            Guardar ajustes
          </button>
        )}
      </div>
    </form>
  );
}
