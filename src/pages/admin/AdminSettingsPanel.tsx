import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { LoadingSkeleton } from "../../components/LoadingSkeleton";
import { usePortalToast } from "../../components/PageHeader";
import { portalApi } from "../../lib/api/portalApi";

export function AdminSettingsPanel() {
  const toast = usePortalToast();
  const queryClient = useQueryClient();

  const { data: settings, isLoading } = useQuery({
    queryKey: ["portal-settings"],
    queryFn: () => portalApi.getPortalSettings(),
  });

  const [deptName, setDeptName] = useState("Department of Chemistry");
  const [collegeName, setCollegeName] = useState("Academic Institution");
  const [domainsText, setDomainsText] = useState("");
  const [allowSelfEnroll, setAllowSelfEnroll] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setDeptName(settings.department_name);
    setCollegeName(settings.college_name);
    setDomainsText(settings.allowed_email_domains.join(", "));
    setAllowSelfEnroll(settings.allow_student_nptel_self_enroll);
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: () =>
      portalApi.updatePortalSettings({
        department_name: deptName.trim(),
        college_name: collegeName.trim(),
        allowed_email_domains: domainsText
          .split(",")
          .map((d) => d.trim().toLowerCase())
          .filter(Boolean),
        allow_student_nptel_self_enroll: allowSelfEnroll,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["portal-settings"] });
      toast("Department portal settings saved");
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Failed to save settings"),
  });

  if (isLoading) return <LoadingSkeleton rows={3} label="Loading portal settings" />;

  return (
    <section className="surface settings-panel">
      <h2>Department portal configuration</h2>
      <form
        className="auth-form"
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
      >
        <div className="field-grid-2">
          <label className="field-label">
            <span>Department name</span>
            <input
              className="field-input"
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
            />
          </label>
          <label className="field-label">
            <span>Institution / College name</span>
            <input
              className="field-input"
              value={collegeName}
              onChange={(e) => setCollegeName(e.target.value)}
            />
          </label>
        </div>
        <label className="field-label">
          <span>
            Approved institutional email domains (comma-separated, leave blank for invite-only)
          </span>
          <input
            className="field-input"
            value={domainsText}
            onChange={(e) => setDomainsText(e.target.value)}
            placeholder="chemistry.edu, college.ac.in"
          />
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={allowSelfEnroll}
            onChange={(e) => setAllowSelfEnroll(e.target.checked)}
          />
          <span>Allow students to self-enroll across all active NPTEL courses</span>
        </label>
        <div>
          <button className="button primary" type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? "Saving..." : "Save portal configuration"}
          </button>
        </div>
      </form>
    </section>
  );
}
