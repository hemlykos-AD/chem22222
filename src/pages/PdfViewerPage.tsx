import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Focus,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { LoadingSkeleton } from "../components/LoadingSkeleton";
import { usePortalToast } from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { portalApi, triggerBlobDownload } from "../lib/api/portalApi";
import { formatDisplayDate, formatFileSize } from "../lib/validation";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function PdfViewerPage() {
  const { id } = useParams();
  const { profile } = useAuth();
  const toast = usePortalToast();

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);

  const viewerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);

  const {
    data: doc,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["academic-file", id],
    queryFn: () => portalApi.getAcademicFileById(id || ""),
    enabled: Boolean(id),
  });

  useEffect(() => {
    let cancelled = false;
    setPdfBytes(null);
    setRenderError(null);
    setPage(1);

    if (!doc) return;

    portalApi
      .getAcademicFileBytes(doc)
      .then(async (bytes) => {
        if (cancelled) return;
        setPdfBytes(bytes);
        const loadingTask = pdfjsLib.getDocument({
          data: bytes.slice(),
          isEvalSupported: false,
        });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) {
          void pdfDoc.destroy();
          return;
        }
        pdfDocRef.current = pdfDoc;
        setTotalPages(pdfDoc.numPages);
      })
      .catch((err) => {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : "Failed to render PDF document.");
        }
      });

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
      if (pdfDocRef.current) {
        void pdfDocRef.current.destroy();
        pdfDocRef.current = null;
      }
    };
  }, [doc]);

  useEffect(() => {
    let cancelled = false;
    const pdfDoc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!pdfDoc || !canvas) return;

    if (renderTaskRef.current) {
      renderTaskRef.current.cancel();
      renderTaskRef.current = null;
    }

    pdfDoc
      .getPage(page)
      .then(async (pdfPage) => {
        if (cancelled) return;
        const scale = (zoom / 100) * 1.25;
        const viewport = pdfPage.getViewport({ scale });
        const context = canvas.getContext("2d");
        if (!context) return;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);

        const task = pdfPage.render({
          canvasContext: context,
          viewport,
        });
        renderTaskRef.current = task;
        await task.promise;
        if (renderTaskRef.current === task) {
          renderTaskRef.current = null;
        }
      })
      .catch((err: unknown) => {
        const isCancelled =
          err instanceof Error &&
          (err.name === "RenderingCancelledException" ||
            err.message.toLowerCase().includes("rendering cancelled"));
        if (!cancelled && !isCancelled) {
          setRenderError(err instanceof Error ? err.message : "Failed to render PDF page.");
        }
      });

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    };
  }, [page, zoom, totalPages, pdfBytes]);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void viewerRef.current?.requestFullscreen();
  };

  const handleFitWidth = async () => {
    const pdfDoc = pdfDocRef.current;
    const stage = stageRef.current;
    if (!pdfDoc || !stage) {
      setZoom(100);
      return;
    }
    const pdfPage = await pdfDoc.getPage(page);
    const unscaled = pdfPage.getViewport({ scale: 1 });
    const targetWidth = Math.max(320, stage.clientWidth - 64);
    const pct = Math.round((targetWidth / (unscaled.width * 1.25)) * 100);
    setZoom(Math.max(60, Math.min(180, pct)));
  };

  const handleDownload = async () => {
    if (!doc) return;
    try {
      const bytes = pdfBytes || (await portalApi.getAcademicFileBytes(doc));
      const buffer = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer;
      triggerBlobDownload(new Blob([buffer], { type: "application/pdf" }), doc.file_name);
      if (profile) {
        portalApi.recordDownload(profile.id, doc);
      }
      toast(`Downloaded ${doc.file_name}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to download PDF");
    }
  };

  if (isLoading) return <LoadingSkeleton rows={4} label="Loading document viewer" />;

  if (isError || !doc) {
    return (
      <div className="surface empty-state">
        <FileText size={26} />
        <h3>Document unavailable</h3>
        <p>{error instanceof Error ? error.message : "This PDF could not be found."}</p>
        <Link to="/repository" className="button primary" style={{ marginTop: 14 }}>
          Return to repository
        </Link>
      </div>
    );
  }

  return (
    <div className="pdf-reader" ref={viewerRef}>
      <div className="pdf-reader-head">
        <Link to="/repository" className="pdf-back" aria-label="Back to repository">
          <ArrowLeft size={18} />
        </Link>
        <span className="pdf-file-mark">
          <FileText size={20} />
        </span>
        <div>
          <h1>{doc.title}</h1>
          <p>
            {doc.subject} · {doc.academic_year} · {doc.semester} · {formatFileSize(doc.file_size)} ·
            Uploaded {formatDisplayDate(doc.created_at)}
          </p>
        </div>
        <div className="pdf-head-actions">
          <button className="button secondary" onClick={toggleFullscreen}>
            <Maximize2 size={16} />
            <span>Full screen</span>
          </button>
          <button className="button primary" onClick={() => void handleDownload()}>
            <Download size={16} />
            <span>Download</span>
          </button>
        </div>
      </div>

      <div className="pdf-toolbar">
        <div>
          <button
            className="icon-button"
            disabled={page <= 1}
            aria-label="Previous page"
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            <ChevronLeft size={18} />
          </button>
          <label>
            <input
              aria-label="Current page number"
              value={page}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (!Number.isNaN(next)) setPage(Math.min(totalPages, Math.max(1, next)));
              }}
            />{" "}
            <span>of {totalPages}</span>
          </label>
          <button
            className="icon-button"
            disabled={page >= totalPages}
            aria-label="Next page"
            onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <div>
          <button
            className="icon-button"
            aria-label="Zoom out"
            onClick={() => setZoom((value) => Math.max(60, value - 10))}
          >
            <ZoomOut size={17} />
          </button>
          <span>{zoom}%</span>
          <button
            className="icon-button"
            aria-label="Zoom in"
            onClick={() => setZoom((value) => Math.min(200, value + 10))}
          >
            <ZoomIn size={17} />
          </button>
          <i />
          <button className="fit-button" onClick={() => void handleFitWidth()}>
            <Focus size={16} /> Fit width
          </button>
        </div>
      </div>

      <div className="pdf-stage" ref={stageRef}>
        {renderError ? (
          <div className="surface empty-state" style={{ padding: 32 }}>
            <FileText size={26} />
            <h3>Unable to render preview</h3>
            <p>{renderError}</p>
            <button
              className="button primary"
              style={{ marginTop: 14 }}
              onClick={() => void handleDownload()}
            >
              <Download size={16} /> Download PDF directly
            </button>
          </div>
        ) : !pdfBytes ? (
          <LoadingSkeleton rows={5} label="Rendering PDF pages" />
        ) : (
          <div className="pdf-canvas-wrap">
            <canvas ref={canvasRef} className="pdf-canvas-frame" />
          </div>
        )}
      </div>
    </div>
  );
}
