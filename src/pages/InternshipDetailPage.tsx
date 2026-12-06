import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, Download, ExternalLink, Paperclip } from "lucide-react";
import { Link, useParams } from "react-router";
import { LoadingSkeleton } from "../components/LoadingSkeleton";
import { usePortalToast } from "../components/PageHeader";
import { portalApi } from "../lib/api/portalApi";
import { deriveInternshipPhase, formatDisplayDate, validateExternalUrl } from "../lib/validation";

export function InternshipDetailPage() {
  const { id } = useParams();
  const toast = usePortalToast();

  const { data: item, isLoading } = useQuery({
    queryKey: ["internship", id],
    queryFn: () => portalApi.getInternshipById(id || ""),
    enabled: Boolean(id),
  });

  if (isLoading) return <LoadingSkeleton rows={4} label="Loading internship details" />;

  if (!item) {
    return (
      <div className="surface empty-state">
        <h3>Opportunity not found</h3>
        <p>This listing may have been archived or removed.</p>
        <Link to="/internships" className="button primary" style={{ marginTop: 14 }}>
          Back to internships
        </Link>
      </div>
    );
  }

  const phase = deriveInternshipPhase(item);
  const isClosed = phase === "expired" || phase === "archived";
  const hasValidUrl = validateExternalUrl(item.application_url);
  const monogram = item.institution
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  const handleAttachmentDownload = async () => {
    if (!item.attachment_path) return;
    try {
      await portalApi.downloadBucketAttachment(
        "internship-attachments",
        item.attachment_path,
        `${item.institution}-${item.title}`,
      );
      toast("Attachment downloaded");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to download attachment");
    }
  };

  return (
    <div className="detail-page">
      <Link to="/internships" className="back-link">
        <ArrowLeft size={16} /> Back to internships
      </Link>

      <div className="detail-hero">
        <span className="institution-mark xlarge">{monogram}</span>
        <div>
          <span className="eyebrow">
            {item.institution} · {item.programme_type}
          </span>
          <h1>{item.title}</h1>
          <p>
            {item.location || "India"} · {item.duration || "Duration flexible"}
          </p>
        </div>
        {hasValidUrl && !isClosed ? (
          <a
            href={item.application_url}
            target="_blank"
            rel="noopener noreferrer"
            className="button primary"
          >
            <span>Apply on portal</span>
            <ExternalLink size={16} />
          </a>
        ) : (
          <span className="status-pill neutral">
            {isClosed ? "Applications closed" : "External URL pending"}
          </span>
        )}
      </div>

      <div className="detail-layout">
        <article className="surface prose-card">
          <h2>Programme overview</h2>
          <p>{item.description}</p>

          <h2>Eligibility &amp; focus areas</h2>
          <div className="check-list">
            <span>
              <Check size={16} /> Eligibility: {item.eligibility}
            </span>
            <span>
              <Check size={16} /> Programme: {item.programme_type}
            </span>
            <span>
              <Check size={16} /> Duration: {item.duration || "Not specified"}
            </span>
            <span>
              <Check size={16} /> Stipend: {item.stipend || "As per institute norms"}
            </span>
          </div>

          {item.attachment_path && (
            <button
              type="button"
              className="attachment"
              onClick={() => void handleAttachmentDownload()}
            >
              <Paperclip size={18} />
              <span>
                <strong>Official Programme Brochure</strong>
                <small>{item.attachment_path.split("/").pop()}</small>
              </span>
              <Download size={16} />
            </button>
          )}
        </article>

        <aside className="surface info-panel">
          <h3>Key details</h3>
          <dl>
            <div>
              <dt>Status</dt>
              <dd>
                <span
                  className={`status-pill ${
                    phase === "active"
                      ? "green"
                      : phase === "closing_soon"
                        ? "amber"
                        : phase === "upcoming"
                          ? "blue"
                          : "neutral"
                  }`}
                >
                  {phase.replace("_", " ")}
                </span>
              </dd>
            </div>
            {item.application_start && (
              <div>
                <dt>Opens</dt>
                <dd>{formatDisplayDate(item.application_start)}</dd>
              </div>
            )}
            <div>
              <dt>Deadline</dt>
              <dd className={phase === "closing_soon" || phase === "expired" ? "danger-text" : ""}>
                {formatDisplayDate(item.application_deadline)}
              </dd>
            </div>
            <div>
              <dt>Stipend</dt>
              <dd>{item.stipend || "Not specified"}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>{item.location || "India"}</dd>
            </div>
          </dl>
          {hasValidUrl && !isClosed && (
            <a
              href={item.application_url}
              target="_blank"
              rel="noopener noreferrer"
              className="button primary"
              style={{ width: "100%" }}
            >
              <span>Open application portal</span>
              <ExternalLink size={15} />
            </a>
          )}
          <p className="fine-print">
            Verify host institution guidelines and obtain department endorsement before submitting.
          </p>
        </aside>
      </div>
    </div>
  );
}
