import { ArrowRight } from "lucide-react";
import { Link, useOutletContext } from "react-router";

export interface ShellOutletContext {
  onToast?: (message: string) => void;
}

export function usePortalToast() {
  const ctx = useOutletContext<ShellOutletContext | undefined>();
  return ctx?.onToast ?? (() => {});
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div className="header-action">{action}</div>}
    </div>
  );
}

export function SectionHeading({ title, link }: { title: string; link?: string }) {
  return (
    <div className="section-heading">
      <h2>{title}</h2>
      {link && (
        <Link to={link}>
          View all <ArrowRight size={15} />
        </Link>
      )}
    </div>
  );
}
