"use client";

import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export type Preferences = {
  timezone: string;
  work_start: string;
  work_end: string;
  deep_work_start: string;
  deep_work_end: string;
  errand_start: string;
  errand_end: string;
  call_start: string;
  call_end: string;
  quiet_hours_start: string;
  quiet_hours_end: string;
  default_task_minutes: number;
};

export function PreferencesForm({ initial }: { initial: Preferences }) {
  const [prefs, setPrefs] = useState<Preferences>(initial);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  function set<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    setPrefs((p) => ({ ...p, [key]: value }));
    setSaved(false);
  }

  async function save() {
    setSaving(true);
    const supabase = createSupabaseBrowserClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setSaving(false);
      return;
    }
    const { timezone, ...rest } = prefs;
    await Promise.all([
      supabase.from("users").update({ timezone }).eq("id", user.id),
      supabase
        .from("user_preferences")
        .upsert({ user_id: user.id, ...rest, updated_at: new Date().toISOString() }),
    ]);
    setSaving(false);
    setSaved(true);
  }

  return (
    <div className="grid gap-3 grid-cols-2">
      <Field label="Timezone (IANA)">
        <input
          type="text"
          value={prefs.timezone}
          onChange={(e) => set("timezone", e.target.value)}
          className="input"
        />
      </Field>
      <Field label="Default task length (min)">
        <input
          type="number"
          min={5}
          max={480}
          value={prefs.default_task_minutes}
          onChange={(e) => set("default_task_minutes", Number(e.target.value))}
          className="input"
        />
      </Field>
      <TimeRow label="Work" start={prefs.work_start} end={prefs.work_end} onStart={(v) => set("work_start", v)} onEnd={(v) => set("work_end", v)} />
      <TimeRow label="Deep work" start={prefs.deep_work_start} end={prefs.deep_work_end} onStart={(v) => set("deep_work_start", v)} onEnd={(v) => set("deep_work_end", v)} />
      <TimeRow label="Errands" start={prefs.errand_start} end={prefs.errand_end} onStart={(v) => set("errand_start", v)} onEnd={(v) => set("errand_end", v)} />
      <TimeRow label="Calls" start={prefs.call_start} end={prefs.call_end} onStart={(v) => set("call_start", v)} onEnd={(v) => set("call_end", v)} />
      <TimeRow label="Quiet hours" start={prefs.quiet_hours_start} end={prefs.quiet_hours_end} onStart={(v) => set("quiet_hours_start", v)} onEnd={(v) => set("quiet_hours_end", v)} />

      <div className="col-span-2 flex items-center gap-3 pt-2">
        <button
          onClick={save}
          disabled={saving}
          className="px-3 py-2 rounded bg-accent text-black text-sm font-medium disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save preferences"}
        </button>
        {saved && <span className="text-xs text-green-300">Saved.</span>}
      </div>

      <style>{`
        .input { background: #141821; border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; padding: 6px 8px; color: #e6e8ef; outline: none; }
        .input:focus { border-color: #7c9cff; }
      `}</style>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-white/60">
      <span>{label}</span>
      {children}
    </label>
  );
}

function TimeRow(props: {
  label: string;
  start: string;
  end: string;
  onStart: (v: string) => void;
  onEnd: (v: string) => void;
}) {
  return (
    <div className="col-span-2 grid grid-cols-[1fr_auto_1fr] items-end gap-2">
      <Field label={`${props.label} start`}>
        <input type="time" value={props.start} onChange={(e) => props.onStart(e.target.value)} className="input" />
      </Field>
      <span className="text-white/40 pb-2">→</span>
      <Field label={`${props.label} end`}>
        <input type="time" value={props.end} onChange={(e) => props.onEnd(e.target.value)} className="input" />
      </Field>
    </div>
  );
}
