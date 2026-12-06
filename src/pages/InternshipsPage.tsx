import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, BellRing, Clock3, MapPin, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { InteractiveSurface } from "../components/InteractiveSurface";
import { LoadingSkeleton } from "../components/LoadingSkeleton";
import { PageHeader } from "../components/PageHeader";
import { portalApi } from "../lib/api/portalApi";
import type { Internship, InternshipPhase } from "../lib/types";
import { deriveInternshipPhase, formatDisplayDate } from "../lib/validation";

const PHASE_LABELS: Record<
  InternshipPhase,
  { label: string; tone: "green" | "amber" | "red" | "blue" | "neutral" }
> = {
  active: { label: "Active", tone: "green" },
  closing_soon: { label: "Closing soon", tone: "amber" },
  upcoming: { label: "Upcoming", tone: "blue" },
  expired: { label: "Closed", tone: "neutral" },
  draft: { label: "Draft", tone: "neutral" },
  archived: { label: "Archived", tone: "neutral" },
};

function OpportunityCard({ item }: { item: Internship }) {
  const phase = deriveInternshipPhase(item);
  const badge = PHASE_LABELS[phase];
  const monogram = item.institution
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <InteractiveSurface to={`/internships/${item.id}`} className="opportunity-card">
      <div className="opportunity-top">
        <span className="institution-mark">{monogram}</span>
        <div>
          <small>{item.institution}</small>
          <h3>{item.title}</h3>
        </div>
        <ArrowUpRight size={18} />
      </div>
      <p>{item.description}</p>
      <div className="opportunity-facts">
        <span>
          <MapPin size={15} />
          {item.location || "India"}
        </span>
        <span>
          <Clock3 size={15} />
          {item.duration || "Flexible"}
        </span>
      </div>
      <div className="opportunity-bottom">
        <span className={`status-pill ${badge.tone}`}>
          {phase === "expired"
            ? "Closed"
            : `Closes ${formatDisplayDate(item.application_deadline)}`}
        </span>
        <span>{item.programme_type}</span>
      </div>
    </InteractiveSurface>
  );
}

export function InternshipsPage() {
  const [institutionFilter, setInstitutionFilter] = useState("All");
  const [phaseFilter, setPhaseFilter] = useState<"all" | "active" | "upcoming" | "expired">("all");
  const [eligibilityFilter, setEligibilityFilter] = useState("All");
  const [search, setSearch] = useState("");

  const {
    data: internships = [],
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["internships", false],
    queryFn: () => portalApi.listInternships(false),
  });

  const institutionTabs = ["All", "IIT", "IISER", "IACS", "CSIR", "Universities"];

  const eligibilities = useMemo(
    () => ["All", ...Array.from(new Set(internships.map((i) => i.eligibility).filter(Boolean)))],
    [internships],
  );

  const featured = useMemo(() => {
    const activeFeatured = internships.find((i) => {
      const p = deriveInternshipPhase(i);
      return i.featured && (p === "active" || p === "closing_soon");
    });
    if (activeFeatured) return activeFeatured;
    return internships.find((i) => {
      const p = deriveInternshipPhase(i);
      return p === "active" || p === "closing_soon";
    });
  }, [internships]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return internships.filter((item) => {
      const phase = deriveInternshipPhase(item);
      if (phaseFilter === "active" && phase !== "active" && phase !== "closing_soon") return false;
      if (phaseFilter === "upcoming" && phase !== "upcoming") return false;
      if (phaseFilter === "expired" && phase !== "expired") return false;

      if (institutionFilter !== "All") {
        const inst = item.institution.toLowerCase();
        if (institutionFilter === "Universities") {
          if (
            !inst.includes("university") &&
            !item.programme_type.toLowerCase().includes("university")
          ) {
            return false;
          }
        } else if (!inst.includes(institutionFilter.toLowerCase())) {
          return false;
        }
      }

      if (eligibilityFilter !== "All" && item.eligibility !== eligibilityFilter) return false;
      if (
        q &&
        !`${item.title} ${item.institution} ${item.description} ${item.location}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [internships, phaseFilter, institutionFilter, eligibilityFilter, search]);

  const featuredDays = featured
    ? Math.max(
        0,
        Math.ceil(
          (new Date(`${featured.application_deadline.slice(0, 10)}T23:59:59`).getTime() -
            Date.now()) /
            86_400_000,
        ),
      )
    : 0;

  return (
    <>
      <PageHeader
        title="Internship Opportunities"
        description="Discover research programmes, fellowships and academic opportunities across leading institutes."
        action={
          <Link to="/settings" className="button secondary">
            <BellRing size={17} /> Manage alerts
          </Link>
        }
      />

      {featured && (
        <InteractiveSurface to={`/internships/${featured.id}`} className="featured-opportunity">
          <div>
            <span className="eyebrow">Featured opportunity</span>
            <div className="featured-brand">
              <span className="institution-mark large">
                {featured.institution
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join("")
                  .toUpperCase()}
              </span>
              <div>
                <small>{featured.institution}</small>
                <h2>{featured.title}</h2>
              </div>
            </div>
            <p>{featured.description}</p>
            <div className="featured-meta">
              <span>
                <MapPin size={15} /> {featured.location || "India"}
              </span>
              <span>
                <Clock3 size={15} /> {featured.duration || "Summer"}
              </span>
              <span>Eligibility: {featured.eligibility}</span>
            </div>
          </div>
          <div className="featured-deadline">
            <small>Closes</small>
            <strong>{featuredDays}</strong>
            <span>day{featuredDays === 1 ? "" : "s"} left</span>
            <i>{formatDisplayDate(featured.application_deadline)}</i>
          </div>
        </InteractiveSurface>
      )}

      <section className="section">
        <div className="pill-tabs" role="tablist" aria-label="Institution filter">
          {institutionTabs.map((item) => (
            <button
              key={item}
              role="tab"
              aria-selected={institutionFilter === item}
              className={institutionFilter === item ? "active" : ""}
              onClick={() => setInstitutionFilter(item)}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="filterbar">
          <label className="search-input">
            <Search size={17} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search internships or institutions"
            />
          </label>
          <select
            className="filter-select"
            aria-label="Filter by status"
            value={phaseFilter}
            onChange={(e) =>
              setPhaseFilter(e.target.value as "all" | "active" | "upcoming" | "expired")
            }
          >
            <option value="all">All statuses</option>
            <option value="active">Active &amp; closing soon</option>
            <option value="upcoming">Upcoming</option>
            <option value="expired">Closed</option>
          </select>
          <select
            className="filter-select"
            aria-label="Filter by eligibility"
            value={eligibilityFilter}
            onChange={(e) => setEligibilityFilter(e.target.value)}
          >
            {eligibilities.map((el) => (
              <option key={el} value={el}>
                {el === "All" ? "All eligibilities" : el}
              </option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <LoadingSkeleton rows={3} label="Loading internship opportunities" />
        ) : isError ? (
          <div className="alert-banner error">
            <span>{error instanceof Error ? error.message : "Failed to load internships."}</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="surface empty-state">
            <Search size={24} />
            <h3>No matching opportunities</h3>
            <p>Adjust your institution, status, or eligibility filters.</p>
          </div>
        ) : (
          <div className="opportunity-grid">
            {filtered.map((item) => (
              <OpportunityCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
