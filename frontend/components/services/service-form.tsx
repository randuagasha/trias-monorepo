import { useId, type FormEvent } from "react";
import { Loader2, Plus, Save, X } from "lucide-react";
import type { ServiceFields,ServiceItem } from "./types";

const FIELD_CLASS = "min-w-0 w-full border border-[var(--color-charcoal)]/30 bg-[var(--color-paper)] px-2.5 py-2 text-sm focus:bg-white disabled:opacity-70";
const CRITICALITIES = ["P0", "P1", "P2", "P3"] as const;
const HEALTH_STATUSES = ["OPERATIONAL", "DEGRADED", "OUTAGE"] as const;

export function ServiceForm({ service, busy, onCancel, onSave }: {
  service?: ServiceItem;
  busy: boolean;
  onCancel: () => void;
  onSave: (fields: ServiceFields, slug: string) => void;
}) {
  const titleId = useId();
  const SubmitIcon = service ? Save : Plus;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const criticality = CRITICALITIES.find((value) => value === form.get("criticality")) ?? "P1";
    const healthStatus = HEALTH_STATUSES.find((value) => value === form.get("healthStatus")) ?? "OPERATIONAL";
    onSave({
      name: String(form.get("name") ?? "").trim(),
      endpointPath: String(form.get("endpointPath") ?? "").trim(),
      criticality,
      healthStatus,
      description: String(form.get("description") ?? "").trim(),
    }, String(form.get("slug") ?? "").trim().toLowerCase());
  }

  return (
    <form aria-labelledby={titleId} className="grid min-w-0 gap-4" onSubmit={handleSubmit} noValidate>
      <div className="flex items-center justify-between gap-2">
        <h2 id={titleId} className="font-semibold wrap-anywhere">{service ? `Edit ${service.slug}` : "Add a service"}</h2>
        <button type="button" aria-label="Cancel" disabled={busy} onClick={onCancel} className="grid h-8 w-8 shrink-0 place-items-center border border-[var(--color-charcoal)]">
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
        {!service && (
          <label className="grid gap-1 text-xs font-medium">
            Service slug
            <input name="slug" required placeholder="checkout-api" className={FIELD_CLASS} />
          </label>
        )}
        <label className="grid gap-1 text-xs font-medium">
          Service name
          <input name="name" required defaultValue={service?.name} className={FIELD_CLASS} />
        </label>
        <label className="grid gap-1 text-xs font-medium">
          Endpoint path
          <input name="endpointPath" required defaultValue={service?.endpointPath} placeholder="/api/checkout" className={FIELD_CLASS} />
        </label>
        <label className="grid gap-1 text-xs font-medium">
          Criticality
          <select name="criticality" defaultValue={service?.criticality ?? "P1"} className={FIELD_CLASS}>
            {CRITICALITIES.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium">
          Health status
          <select name="healthStatus" defaultValue={service?.healthStatus ?? "OPERATIONAL"} className={FIELD_CLASS}>
            {HEALTH_STATUSES.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium sm:col-span-2">
          Description
          <textarea required name="description" rows={3} defaultValue={service?.description} className={FIELD_CLASS} />
        </label>
      </fieldset>
      <button type="submit" disabled={busy} className="inline-flex min-h-9 justify-self-start items-center gap-2 border border-[var(--color-charcoal)] bg-[var(--color-sage)] px-3 text-sm font-semibold shadow-[3px_3px_0_var(--color-charcoal)] disabled:opacity-60">
        {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <SubmitIcon size={14} aria-hidden="true" />}
        {busy ? "Saving…" : service ? "Save changes" : "Add service"}
      </button>
    </form>
  );
}
