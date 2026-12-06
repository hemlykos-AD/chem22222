import { useQuery } from "@tanstack/react-query";
import { BookOpen, ChevronRight, Download, FileText, LayoutGrid, List, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { LoadingSkeleton } from "../components/LoadingSkeleton";
import { PageHeader } from "../components/PageHeader";
import { PortalModal } from "../components/PortalModal";
import { useAuth } from "../contexts/AuthContext";
import { portalApi } from "../lib/api/portalApi";
import { ACADEMIC_YEARS, type AcademicYear, type FileCategory } from "../lib/types";
import { formatDisplayDate, formatFileSize } from "../lib/validation";

export function RepositoryPage() {
  const { profile } = useAuth();
  const [year, setYear] = useState<AcademicYear>(profile?.academic_year || "UG 3rd Year");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | FileCategory>("all");
  const [semester, setSemester] = useState("all");
  const [subject, setSubject] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "title">("newest");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [historyOpen, setHistoryOpen] = useState(false);

  const {
    data: files = [],
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["academic-files"],
    queryFn: () => portalApi.listAcademicFiles(),
  });

  const yearFiles = useMemo(() => files.filter((f) => f.academic_year === year), [files, year]);
  const pyqCount = yearFiles.filter((f) => f.category === "previous_year_question").length;
  const noteCount = yearFiles.filter((f) => f.category === "study_note").length;

  const semesters = useMemo(
    () => Array.from(new Set(yearFiles.map((f) => f.semester))).sort(),
    [yearFiles],
  );
  const subjects = useMemo(
    () => Array.from(new Set(yearFiles.map((f) => f.subject))).sort(),
    [yearFiles],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return yearFiles
      .filter((doc) => {
        if (category !== "all" && doc.category !== category) return false;
        if (semester !== "all" && doc.semester !== semester) return false;
        if (subject !== "all" && doc.subject !== subject) return false;
        if (q && !`${doc.title} ${doc.subject} ${doc.description}`.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "newest") return b.created_at.localeCompare(a.created_at);
        if (sortBy === "oldest") return a.created_at.localeCompare(b.created_at);
        return a.title.localeCompare(b.title);
      });
  }, [yearFiles, category, semester, subject, query, sortBy]);

  const downloadHistory = profile ? portalApi.getDownloadHistory(profile.id) : [];

  const categoryTitle =
    category === "previous_year_question"
      ? "Previous Year Questions"
      : category === "study_note"
        ? "Notes (PDFs)"
        : "All resources";

  return (
    <>
      <PageHeader
        title="Academic Repository"
        description="Your central library for question papers, study notes and academic resources."
        action={
          <button className="button secondary" onClick={() => setHistoryOpen(true)}>
            <Download size={17} /> Download history
          </button>
        }
      />

      <div className="year-tabs" role="tablist" aria-label="Academic year folders">
        {ACADEMIC_YEARS.map((item) => (
          <button
            role="tab"
            aria-selected={year === item}
            className={year === item ? "active" : ""}
            onClick={() => {
              setYear(item);
              setSemester("all");
              setSubject("all");
            }}
            key={item}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="category-grid">
        <button
          className={`category-card ${category === "previous_year_question" ? "selected" : ""}`}
          onClick={() =>
            setCategory(category === "previous_year_question" ? "all" : "previous_year_question")
          }
        >
          <span className="feature-icon blue">
            <FileText size={23} />
          </span>
          <div>
            <strong>Previous Year Questions</strong>
            <small>
              {pyqCount} PDF document{pyqCount === 1 ? "" : "s"}
            </small>
          </div>
          <ChevronRight size={18} />
        </button>

        <button
          className={`category-card ${category === "study_note" ? "selected" : ""}`}
          onClick={() => setCategory(category === "study_note" ? "all" : "study_note")}
        >
          <span className="feature-icon violet">
            <BookOpen size={23} />
          </span>
          <div>
            <strong>Notes (PDFs)</strong>
            <small>
              {noteCount} PDF document{noteCount === 1 ? "" : "s"}
            </small>
          </div>
          <ChevronRight size={18} />
        </button>
      </div>

      <section className="section">
        <div className="section-heading repository-heading">
          <div>
            <h2>{categoryTitle}</h2>
            <p>
              {year} · {filtered.length} document{filtered.length === 1 ? "" : "s"} shown
            </p>
          </div>
          <div className="view-controls">
            <button
              className={viewMode === "list" ? "active" : ""}
              onClick={() => setViewMode("list")}
              aria-label="List view"
            >
              <List size={17} />
            </button>
            <button
              className={viewMode === "grid" ? "active" : ""}
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
            >
              <LayoutGrid size={17} />
            </button>
          </div>
        </div>

        <div className="filterbar">
          <label className="search-input">
            <Search size={17} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search documents"
            />
          </label>
          <select
            className="filter-select"
            aria-label="Filter by semester"
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
          >
            <option value="all">All semesters</option>
            {semesters.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            className="filter-select"
            aria-label="Filter by subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          >
            <option value="all">All subjects</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            className="filter-select"
            aria-label="Sort documents"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "title")}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="title">Title A–Z</option>
          </select>
        </div>

        {isLoading ? (
          <LoadingSkeleton rows={4} label="Loading repository files" />
        ) : isError ? (
          <div className="alert-banner error" role="alert">
            <span>
              {error instanceof Error ? error.message : "Failed to load repository files."}
            </span>
          </div>
        ) : viewMode === "list" ? (
          <div className="surface document-table repository-table">
            <div className="table-head">
              <span>Name</span>
              <span>Academic year</span>
              <span>Size</span>
              <span>Uploaded</span>
              <span />
            </div>
            {filtered.map((doc) => (
              <div className="document-row" key={doc.id}>
                <span className="pdf-icon">
                  <FileText size={20} />
                </span>
                <Link to={`/repository/${doc.id}`} className="document-title">
                  <strong>{doc.title}</strong>
                  <small>
                    {doc.subject} · {doc.semester}
                  </small>
                </Link>
                <span className="document-year">{doc.academic_year}</span>
                <span className="document-meta">{formatFileSize(doc.file_size)}</span>
                <span className="document-meta">{formatDisplayDate(doc.created_at)}</span>
                <Link
                  to={`/repository/${doc.id}`}
                  className="icon-button document-action"
                  aria-label={`Preview ${doc.title}`}
                >
                  <ChevronRight size={18} />
                </Link>
              </div>
            ))}
            {filtered.length === 0 && (
              <div className="empty-state">
                <Search size={25} />
                <h3>No documents found</h3>
                <p>Try changing your academic year, category, or search filters.</p>
              </div>
            )}
          </div>
        ) : (
          <div className="doc-grid">
            {filtered.map((doc) => (
              <Link to={`/repository/${doc.id}`} className="doc-card" key={doc.id}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span className="pdf-icon">
                    <FileText size={19} />
                  </span>
                  <span className="status-pill neutral">
                    {doc.category === "previous_year_question" ? "Question Paper" : "Study Note"}
                  </span>
                </div>
                <div>
                  <strong style={{ fontSize: 13 }}>{doc.title}</strong>
                  <p style={{ marginTop: 4, fontSize: 11, color: "var(--text-2)" }}>
                    {doc.subject} · {doc.semester}
                  </p>
                </div>
                <div className="doc-card-meta">
                  <span>{formatFileSize(doc.file_size)}</span>
                  <span>{formatDisplayDate(doc.created_at)}</span>
                </div>
              </Link>
            ))}
            {filtered.length === 0 && (
              <div className="surface empty-state" style={{ gridColumn: "1 / -1" }}>
                <Search size={25} />
                <h3>No documents found</h3>
                <p>Try changing your academic year, category, or search filters.</p>
              </div>
            )}
          </div>
        )}
      </section>

      <PortalModal
        open={historyOpen}
        title="Recent download history"
        onClose={() => setHistoryOpen(false)}
      >
        {downloadHistory.length === 0 ? (
          <div className="empty-state" style={{ minHeight: 140 }}>
            <Download size={22} />
            <h3>No downloads recorded yet</h3>
            <p>PDFs you download from the viewer will appear here.</p>
          </div>
        ) : (
          downloadHistory.map((item) => (
            <Link
              key={item.id}
              to={`/repository/${item.file_id}`}
              onClick={() => setHistoryOpen(false)}
              className="activity-row"
              style={{ textDecoration: "none", color: "inherit" }}
            >
              <span className="pdf-icon">
                <FileText size={16} />
              </span>
              <div>
                <strong>{item.title}</strong>
                <small>
                  {item.subject} · {formatDisplayDate(item.downloaded_at)}
                </small>
              </div>
            </Link>
          ))
        )}
      </PortalModal>
    </>
  );
}
