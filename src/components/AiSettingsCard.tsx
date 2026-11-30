import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, Pill } from "@/components/kit";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";

type AiSettings = { enabled: boolean; configured: boolean };

export function AiSettingsCard() {
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void api<AiSettings>("/weekly/ai/settings")
      .then((result) => {
        if (active) setSettings(result);
      })
      .catch((failure: unknown) => {
        if (active) setError(failure instanceof Error ? failure.message : "Unavailable");
      });
    return () => {
      active = false;
    };
  }, []);

  const toggle = async (enabled: boolean) => {
    setSaving(true);
    try {
      const result = await api<AiSettings>("/weekly/ai/settings", {
        method: "PUT",
        body: JSON.stringify({ enabled }),
      });
      setSettings(result);
      toast.success(enabled ? "AI assistant turned on" : "AI assistant turned off");
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : "Could not save the AI setting");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold">AI assistant</h2>
        {settings && (
          <Pill tone={settings.enabled && settings.configured ? "primary" : "muted"}>
            {settings.enabled && settings.configured ? "On" : "Off"}
          </Pill>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {settings && (
        <div className="mt-4 space-y-3 text-sm">
          <p>
            AI provider:{" "}
            <span className="font-medium">
              {settings.configured ? "Configured" : "No API key on the server"}
            </span>
          </p>
          <label className="flex items-center justify-between gap-3 border-t pt-3">
            <span className="font-medium">AI help in plans and reports</span>
            <Switch
              aria-label="AI help in plans and reports"
              checked={settings.enabled}
              disabled={saving || (!settings.configured && !settings.enabled)}
              onCheckedChange={(checked) => void toggle(checked)}
            />
          </label>
        </div>
      )}
    </Card>
  );
}
