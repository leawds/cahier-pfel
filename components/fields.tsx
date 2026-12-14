import type { Course } from "@/lib/data";

export function Hidden({ name, value }: { name: string; value: string }) {
  return <input type="hidden" name={name} value={value} />;
}

export function Field({
  label,
  name,
  value,
  required = true,
  max,
  min,
  placeholder,
  type = "text",
  autoComplete,
}: {
  label: string;
  name: string;
  value?: string;
  required?: boolean;
  max?: number;
  min?: number;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        name={name}
        defaultValue={value}
        type={type}
        required={required}
        maxLength={max}
        minLength={min}
        placeholder={placeholder}
        autoComplete={autoComplete}
      />
    </label>
  );
}

export function Area({
  label,
  name,
  value,
  required = true,
  max,
  min,
  placeholder,
  rows = 4,
}: {
  label: string;
  name: string;
  value?: string;
  required?: boolean;
  max?: number;
  min?: number;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <textarea
        name={name}
        defaultValue={value}
        rows={rows}
        required={required}
        maxLength={max}
        minLength={min}
        placeholder={placeholder}
      />
    </label>
  );
}

export function CourseFields({ course }: { course?: Course }) {
  return (
    <>
      <div className="field-grid">
        <Field label="Titre du cours" name="title" value={course?.title} min={3} max={100} placeholder="Ex. Introduction aux réseaux" />
        <Field label="Discipline" name="category" value={course?.category} min={2} max={50} placeholder="Ex. Informatique" />
      </div>
      <Area
        label="Description"
        name="summary"
        value={course?.summary}
        min={12}
        max={1200}
        placeholder="Présente les objectifs et le contenu du cours (12 caractères minimum)."
      />
      <label className="field">
        <span>Couleur de la couverture</span>
        <select name="tone" defaultValue={course?.tone || "blue"}>
          <option value="blue">Bleu encre</option>
          <option value="sage">Vert sauge</option>
          <option value="gold">Ocre</option>
        </select>
      </label>
    </>
  );
}
