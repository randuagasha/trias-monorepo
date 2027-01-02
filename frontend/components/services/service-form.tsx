import { useId, type FormEvent } from "react";
import { Loader2, Plus, Save, X } from "lucide-react";
import {
  SERVICE_HEALTH_LABEL,
  SERVICE_PRIORITIES,
  type ServiceFields,
  type ServiceItem,
} from "./types";
const HEALTH_STATUSES = ["OPERATIONAL", "DEGRADED", "OUTAGE"] as const;

export function ServiceForm({
  service,
  busy,
  onCancel,
  onSave,
}: {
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
    const criticality =
      SERVICE_PRIORITIES.find((value) => value === form.get("criticality")) ?? "P1";
    const healthStatus =
      HEALTH_STATUSES.find((value) => value === form.get("healthStatus")) ?? "OPERATIONAL";
    onSave(
      {
        name: String(form.get("name") ?? "").trim(),
        endpointPath: String(form.get("endpointPath") ?? "").trim(),
        criticality,
        healthStatus,
        description: String(form.get("description") ?? "").trim(),
      },
      String(form.get("slug") ?? "")
        .trim()
        .toLowerCase(),
    );
  }

  return (
    <form aria-labelledby={titleId} className="atlas-form" onSubmit={handleSubmit} noValidate>
      <header className="atlas-form-heading">
        <div>
          <span className="atlas-kicker">{service ? "Ubah layanan" : "Layanan baru"}</span>
          <h2 id={titleId}>{service?.name ?? "Tambah layanan"}</h2>
          {service && <code>{service.slug}</code>}
        </div>
        <button
          type="button"
          aria-label="Tutup formulir"
          disabled={busy}
          onClick={onCancel}
          className="atlas-icon-button"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <fieldset disabled={busy} className="atlas-form-fields">
        <fieldset className="atlas-form-group">
          <legend>Identitas layanan</legend>
          {!service && (
            <label>
              Slug
              <input
                name="slug"
                required
                placeholder="checkout-api"
                className="atlas-technical-input"
              />
            </label>
          )}
          <label>
            Nama layanan
            <input name="name" required defaultValue={service?.name} />
          </label>
          <label>
            Endpoint
            <input
              name="endpointPath"
              required
              defaultValue={service?.endpointPath}
              placeholder="/api/checkout"
              className="atlas-technical-input"
            />
          </label>
        </fieldset>

        <fieldset className="atlas-form-group atlas-form-classification">
          <legend>Pengaturan layanan</legend>
          <label>
            Prioritas layanan
            <select
              name="criticality"
              defaultValue={service?.criticality ?? "P1"}
              className="atlas-technical-input"
            >
              {SERVICE_PRIORITIES.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Status kesehatan
            <select
              name="healthStatus"
              defaultValue={service?.healthStatus ?? "OPERATIONAL"}
              className="atlas-technical-input"
            >
              {HEALTH_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {SERVICE_HEALTH_LABEL[value]}
                </option>
              ))}
            </select>
          </label>
        </fieldset>

        <label className="atlas-form-description">
          Deskripsi
          <textarea required name="description" rows={3} defaultValue={service?.description} />
        </label>
      </fieldset>

      <button
        type="submit"
        disabled={busy}
        className="atlas-button atlas-button-primary atlas-form-submit"
      >
        {busy ? (
          <Loader2 size={15} className="motion-safe:animate-spin" aria-hidden="true" />
        ) : (
          <SubmitIcon size={15} aria-hidden="true" />
        )}
        {busy ? "Menyimpan…" : service ? "Simpan perubahan" : "Tambah layanan"}
      </button>
    </form>
  );
}
